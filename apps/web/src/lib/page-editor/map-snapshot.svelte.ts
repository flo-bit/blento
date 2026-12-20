import type { PageNode } from '@atmo-dev/kit/page';
import type { PageTask } from '@atmo-dev/kit/page-editor/core';
import {
	cameraKey,
	cameraOf,
	snapshotField,
	snapshotOf,
	type Camera
} from '../page/cards/atlas/snapshot.ts';
import { explicitLook, inheritedLook, type LookThemes } from '../page/look.ts';

export type MapCapture = { key: string; blob: Blob };

// Bound the whole operation, including loading the module, tiles and encoding.
// A missing snapshot must not turn a valid place into a failed save.
export async function captureMap(
	camera: Camera,
	signal: AbortSignal
): Promise<MapCapture | undefined> {
	const job = new AbortController();
	const abort = () => job.abort();
	if (signal.aborted) return;
	signal.addEventListener('abort', abort);
	const timer = setTimeout(abort, 8000);
	try {
		const blob = await Promise.race([
			import('./map-capture.ts').then(({ capture }) => capture(camera, job.signal)),
			new Promise<undefined>((resolve) =>
				job.signal.addEventListener('abort', () => resolve(undefined))
			)
		]);
		if (blob && blob.size && blob.size <= 10_000_000) return { key: cameraKey(camera), blob };
	} catch {
		// No WebGL, blocked tiles, shader error, etc. Keep the live fallback.
	} finally {
		clearTimeout(timer);
		signal.removeEventListener('abort', abort);
		abort();
	}
}

export function storedSnapshot(node: PageNode, tasks: PageTask[]) {
	const pending = tasks.find(
		(task) => task.node === node.id && task.kind === 'uploadImage' && task.field === snapshotField
	);
	return snapshotOf(node.style, pending?.kind === 'uploadImage' ? pending.url : undefined);
}

/** Put the optional pixels and upload in the same history entry as the pin.
 * URLs belong to the editor, not the picker: history may still refer to them. */
export class MapSnapshots {
	#urls: string[] = [];
	#pending = $state.raw<{ flush(): void; cancel(): void }>();
	// The inline picker also accepts a changed pin on outside click. The
	// toolbar click can precede popover dismissal, especially on keyboard.
	acceptPreview = $state.raw<() => void>();
	get pending() {
		return !!this.#pending || !!this.acceptPreview;
	}
	beforePublish() {
		if (this.#pending) this.flush();
		else this.acceptPreview?.();
	}

	/** The picker has accepted a pin. Normally we submit it with the pixels in
	 * one command. Publish (or leaving the picker) can finish the exact same
	 * command synchronously without them. Never open a Kit transaction across
	 * an await, or issue a second edit when late pixels arrive. */
	prepare(camera: Camera, submit: (capture?: MapCapture) => void) {
		this.flush();
		const controller = new AbortController();
		const finish = (capture?: MapCapture) => {
			if (controller.signal.aborted) return;
			cancel();
			submit(capture);
		};
		const cancel = () => {
			if (controller.signal.aborted) return;
			this.#pending = undefined;
			controller.abort();
		};
		const pending = { flush: () => finish(), cancel };
		this.#pending = pending;
		void captureMap(camera, controller.signal).then(finish);
		return pending;
	}
	flush() {
		this.#pending?.flush();
	}
	dispose() {
		this.#pending?.cancel();
		for (const url of this.#urls) URL.revokeObjectURL(url);
		this.#urls.length = 0;
	}
	apply(node: PageNode, tasks: PageTask[], page: string, themes: LookThemes, capture?: MapCapture) {
		const location = node.content;
		if (location?.$type !== 'page.atmo.content#location') return { node, tasks };
		const look =
			explicitLook(node.style) ?? inheritedLook('mapLocation', themes, undefined, node.style);
		const camera = cameraOf({
			lat: location.latitude,
			lon: location.longitude,
			zoom: location.zoom,
			look
		});
		const key = camera && cameraKey(camera);
		const style = { ...node.style } as NonNullable<PageNode['style']> & {
			mapSnapshot?: { key: string };
		};
		if (key && storedSnapshot(node, tasks)?.key === key) return { node, tasks };
		const next = tasks.filter(
			(task) => task.node !== node.id || !('field' in task) || task.field !== snapshotField
		);
		if (typeof style.mapSnapshot?.key === 'string' && style.mapSnapshot.key.startsWith('1:'))
			delete style.mapSnapshot;
		else if (style.mapSnapshot !== undefined || !capture) return { node, tasks };
		if (key && capture?.key === key && capture.blob instanceof Blob) {
			let url: string;
			try {
				url = URL.createObjectURL(capture.blob);
			} catch {
				return { node: { ...node, style }, tasks: next };
			}
			this.#urls.push(url);
			style.mapSnapshot = { key };
			next.push({ kind: 'uploadImage', page, node: node.id, field: snapshotField, url });
		}
		return { node: { ...node, style }, tasks: next };
	}
}
