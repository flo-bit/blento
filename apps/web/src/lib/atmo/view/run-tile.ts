import { createTileHost, readTileTheme, tileProblem, type TilePointer } from '@atmo-dev/kit/tiles';
import { allowedTile } from '../tile-catalog.ts';
import { fitFrame } from './tile-schedule.ts';

// Unlike a feed player, a page already gives each tile its frame and size. Kit's host is shared
// for its loader, its clean-up and its guards; which tiles run is `TileSchedule`'s decision, so
// Kit's own cap is out of the way.
const host = createTileHost({ maxRunning: 64 });

export type RunEvents = {
	/** The tile's runtime is up. */
	onload: () => void;
	/** It stopped by itself, or a guard stopped it: a message for the reader, or none. */
	onstop: (problem?: string) => void;
	/** `code` is the loader's own reason, for a host that retries some. */
	onerror: (problem: string, code?: string) => void;
};

/**
 * Runs a tile in `box`, sized to it, until `signal` aborts. Everything it adds to the page goes
 * with the signal: frame, listeners, observers, and the tile's origin (wiped by Kit's host).
 */
export async function runTile(
	pointer: TilePointer,
	box: HTMLElement,
	prompts: HTMLElement,
	signal: AbortSignal,
	{ onload, onstop, onerror }: RunEvents,
	{ engaged: ready = false }: { engaged?: boolean } = {}
) {
	const key = {};
	host.begin(key, () => onstop());
	signal.addEventListener('abort', () => host.end(key), { once: true });
	const app = await allowedTile(pointer, signal);
	if (signal.aborted) return;
	if (!app) return onerror('This mini-app is not available.');
	// A tile that was just closed is still having its origin wiped.
	await host.settled();
	if (signal.aborted) return;
	let loaded: Awaited<ReturnType<typeof host.load>>;
	try {
		loaded = await host.load(app.pointer, { pinned: true });
	} catch (error) {
		if (!signal.aborted) onerror(tileProblem((error as { code?: string })?.code));
		return;
	}
	const { tile, kit } = loaded;
	if (signal.aborted) return void host.closing(tile.close());
	const cleanup: Array<() => void> = [() => host.closing(tile.close())];
	signal.addEventListener(
		'abort',
		() => {
			for (const stop of cleanup.reverse()) stop();
		},
		{ once: true }
	);

	// The card decides the size. The frame fills it within the manifest's range, scaled down
	// when the card is smaller than the least the tile works at.
	const sizing = tile.manifest?.sizing;
	const place = () => fitFrame({ width: box.clientWidth, height: box.clientHeight }, sizing);
	let fit = place();
	const frame = tile.renderContent(fit.height, { refuse: kit.refusable });
	frame.title = app.name;
	const apply = () => {
		frame.style.width = `${fit.width}px`;
		frame.style.height = `${fit.height}px`;
		frame.style.transform = fit.scale < 1 ? `scale(${fit.scale})` : '';
	};
	apply();
	box.append(frame);
	// The tile hears the size it has; what it asks for itself is not applied.
	const limits = () => ({
		minWidth: fit.width,
		maxWidth: fit.width,
		minHeight: fit.height,
		maxHeight: fit.height
	});
	const sizer = kit.tileSize(tile, frame, { apply: false, limits: limits() });
	cleanup.push(() => sizer.stop());
	const resized = new ResizeObserver(() => {
		const next = place();
		if (next.width === fit.width && next.height === fit.height && next.scale === fit.scale) return;
		fit = next;
		apply();
		sizer.setLimits(limits());
	});
	resized.observe(box);
	cleanup.push(() => resized.disconnect());

	const links = kit.tileLinks(tile, {
		frame,
		open: kit.linkPrompt(prompts, {
			label: 'This WebTile wants to open',
			dismiss: 'Cancel',
			maxShown: 8192
		})
	});
	cleanup.push(() => links.stop());
	// The tile runs and shows from the start, and takes no input until it is picked: a wheel or a
	// finger crossing it scrolls the page, and in the editor a press selects and drags the card.
	const pick = kit.engage(tile, frame, {
		start: ready ? 'engaged' : 'idle',
		label: `Use ${app.name}`,
		onChange: (on, why) => {
			box.toggleAttribute('data-engaged', on);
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

	tile.addEventListener(
		'error',
		(event) => {
			const { reason, stage } = event as Event & { reason?: string; stage?: string };
			onerror(tileProblem(reason, stage), reason);
		},
		{ signal }
	);
	tile.addEventListener(
		'stopped',
		(event) => onstop(tileProblem((event as Event & { reason?: string }).reason)),
		{ signal }
	);
	tile.addEventListener('load', () => onload(), { signal });

	// The page's theme, for a tile that listens (tp-data).
	let listening = false;
	let told = '';
	const send = () => {
		if (!listening || signal.aborted) return;
		const theme = JSON.stringify(readTileTheme(box));
		if (theme === told) return;
		told = theme;
		try {
			tile.sendProtocol('data', 'payload', { theme: JSON.parse(theme) });
		} catch {
			// Not rendered any more: it is being stopped.
		}
	};
	tile.addEventListener(
		'protocol',
		(event) => {
			const { protocol, kind } = event as Event & { protocol?: string; kind?: string };
			if (protocol === 'data' && kind === 'ready') {
				listening = true;
				told = '';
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
