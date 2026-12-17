import { mount, unmount } from 'svelte';
import Player from './TrackPlayer.svelte';

export type Track = { row: HTMLAnchorElement; title: string; src: string };

// Only opt in direct HTTPS audio. Other links keep their normal action.
function track(row: HTMLAnchorElement, local: boolean): Track[] {
	const { protocol, username, password, pathname, href } = row;
	if (
		protocol !== 'https:' ||
		username ||
		password ||
		!/\.(mp3|m4a|ogg|opus|wav|flac|aac)$/i.test(pathname)
	)
		return [];
	const bundled =
		local &&
		/^https:\/\/atmo\.page\/home\/preview\/music\/(near-side|transit|afterglow)\.mp3$/.test(href);
	const title = row.querySelector('span')?.textContent?.trim() || pathname.split('/').pop()!;
	return [{ row, title, src: bundled ? pathname : href }];
}

export function connectTracks(list: HTMLElement, cover: HTMLButtonElement | null, local = false) {
	const tracks = Array.from(list.querySelectorAll<HTMLAnchorElement>('a.row-card[href]')).flatMap(
		(row) => track(row, local)
	);
	if (!tracks.length) return;
	const player = mount(Player, {
		target: cover?.parentElement ?? list,
		props: { cover, tracks }
	});
	return () => void unmount(player);
}

// A duplicated list can still play, but only one player can own a given cover.
const claimed = new WeakSet<HTMLButtonElement>();
export function trackPlayer(id?: string) {
	return (list: HTMLElement) => {
		const image =
			id &&
			list
				.closest('[data-atmo-site]')
				?.querySelector<HTMLButtonElement>(
					`[data-flip-id="${CSS.escape(id)}"] .card-inner > button:has(> img)`
				);
		const cover = image && !claimed.has(image) ? image : null;
		const stop = connectTracks(list, cover, import.meta.env.DEV);
		if (!stop) return;
		if (cover) claimed.add(cover);
		return () => {
			if (cover) claimed.delete(cover);
			stop();
		};
	};
}
