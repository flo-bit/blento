import { mount, unmount } from 'svelte';
import Player from './preview-player.svelte';

export type Track = { row: HTMLAnchorElement; title: string; src: string };

// Only the three bundled recordings stand for files on this origin. Other direct
// audio links in a copy stay on their author's host, even if the filename matches.
function track(row: HTMLAnchorElement): Track[] {
	const { protocol, username, password, pathname, href } = row;
	if (
		protocol !== 'https:' ||
		username ||
		password ||
		!/\.(mp3|m4a|ogg|opus|wav|flac|aac)$/i.test(pathname)
	)
		return [];
	const bundled =
		/^https:\/\/atmo\.page\/home\/preview\/music\/(near-side|transit|afterglow)\.mp3$/.test(href);
	const title = row.querySelector('span')?.textContent?.trim() || pathname.split('/').pop()!;
	return [{ row, title, src: bundled ? pathname : href }];
}

// Enhance the visitor's rendered cards, never the editable document. The image
// button survives art replacement; if the author gave it a link, leave it alone.
export function previewPlayer(root: HTMLElement) {
	const list = root.querySelector<HTMLElement>('#preview-tracks');
	if (!list) return;
	const tracks = Array.from(list.querySelectorAll<HTMLAnchorElement>('a.row-card[href]')).flatMap(
		track
	);
	if (!tracks.length) return;
	const cover = root.querySelector<HTMLButtonElement>(
		'#preview-release [data-flip-id="preview-orbit"] .card-inner > button:has(> img)'
	);
	const player = mount(Player, { target: cover?.parentElement ?? list, props: { cover, tracks } });
	return () => void unmount(player);
}

export function copyPlayer(copy: HTMLElement) {
	let stop: ReturnType<typeof previewPlayer>;
	const mode = new MutationObserver(() => {
		stop?.();
		const visitor = copy.querySelector<HTMLElement>(
			'[data-atmo-site="editor"]:not([data-editing])'
		);
		stop = visitor ? previewPlayer(visitor) : undefined;
	});
	mode.observe(copy, { subtree: true, attributeFilter: ['data-editing'] });
	return () => {
		mode.disconnect();
		stop?.();
	};
}
