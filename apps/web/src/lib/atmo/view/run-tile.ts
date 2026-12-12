import { createTileHost, readTileTheme, tileSupport, type TilePointer } from '@atmo-dev/kit/tiles';
import { allowedTile } from '../tile-catalog.ts';

// Unlike a feed player, a page already provides the tile's frame and its size.
// Share Kit's loader, budget and guards without opening a dialog or moving focus.
const host = createTileHost({ maxRunning: 2 });
export async function runTile(
	pointer: TilePointer,
	box: HTMLElement,
	prompts: HTMLElement,
	signal: AbortSignal,
	{
		onload,
		onstop,
		onerror
	}: { onload: (name: string) => void; onstop: () => void; onerror: () => void }
) {
	if (!tileSupport().supported) return onerror();
	const key = {};
	host.begin(key, onstop);
	signal.addEventListener('abort', () => host.end(key), { once: true });
	const app = await allowedTile(pointer, signal);
	if (signal.aborted) return;
	if (!app) return onerror();
	await host.settled();
	if (signal.aborted) return;
	const { tile, kit } = await host.load(app.pointer, { pinned: true });
	const close = () => host.closing(tile.close());
	if (signal.aborted) return close();
	const cleanup: Array<() => void> = [close];
	signal.addEventListener(
		'abort',
		() => {
			for (const stop of cleanup.reverse()) stop();
		},
		{ once: true }
	);
	const frame = tile.renderContent(Math.max(1, box.clientHeight), { refuse: kit.refusable });
	frame.title = app.name;
	box.append(frame);
	const links = kit.tileLinks(tile, {
		frame,
		open: kit.linkPrompt(prompts, {
			label: 'This WebTile wants to open',
			dismiss: 'Cancel',
			maxShown: 8192
		})
	});
	cleanup.push(() => links.stop());
	// Engagement is independent from loading. Scrolling past an animated tile
	// must not hand the keyboard or wheel to a third-party document.
	const pick = kit.engage(tile, frame, {
		start: 'idle',
		label: `Use ${app.name}`,
		onChange: (on, why) => {
			if (on && why === 'picked') focus.focus();
		}
	});
	cleanup.push(() => pick.stop());
	const engaged = () => pick.engaged;
	const scroll = kit.guardScroll(tile, frame, { engaged, own: 'patch', undo: true });
	cleanup.push(() => scroll.stop());
	const focus = kit.guardFocus(tile, frame, {
		engaged,
		enterLabel: `Use the keyboard in ${app.name}`
	});
	cleanup.push(() => focus.stop());
	tile.addEventListener('error', onerror, { signal });
	tile.addEventListener('stopped', onstop, { signal });
	tile.addEventListener('load', () => onload(app.name), { signal });
	let listening = false;
	const send = () => {
		if (listening && !signal.aborted)
			tile.sendProtocol('data', 'payload', { theme: readTileTheme(box) });
	};
	tile.addEventListener(
		'protocol',
		(event) => {
			const { protocol, kind } = event as Event & { protocol?: string; kind?: string };
			if (protocol === 'data' && kind === 'ready') {
				listening = true;
				send();
			}
		},
		{ signal }
	);
	const observer = new MutationObserver(send);
	for (const element of [
		document.documentElement,
		document.body,
		box.closest('[data-atmo-site]')
	]) {
		if (element)
			observer.observe(element, {
				attributes: true,
				attributeFilter: ['class', 'style', 'data-theme']
			});
	}
	cleanup.push(() => observer.disconnect());
	matchMedia('(prefers-color-scheme: dark)').addEventListener('change', send, { signal });
}
