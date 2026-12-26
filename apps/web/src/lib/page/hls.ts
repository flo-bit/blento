/**
 * Plays an HLS playlist in `el` and returns the cleanup. hls.js is large and most pages have no
 * video, so it loads only here. Browsers it does not support play the playlist directly.
 */
export function playHls(
	el: HTMLMediaElement,
	playlist: string,
	onReady: () => void = () => {}
): () => void {
	let stopped = false;
	let detach = () => {};

	const native = () => {
		if (!el.canPlayType('application/vnd.apple.mpegurl')) return false;
		el.addEventListener('canplay', onReady);
		detach = () => {
			el.removeEventListener('canplay', onReady);
			el.pause();
			el.removeAttribute('src');
			el.load();
		};
		el.src = playlist;
		return true;
	};

	const start = async () => {
		const loaded = await import('hls.js').catch(() => undefined);
		if (stopped) return;
		if (!loaded) {
			// The connection dropped before the player arrived: play without it or try again.
			if (native()) return;
			window.addEventListener('online', start, { once: true });
			detach = () => window.removeEventListener('online', start);
			return;
		}
		const Hls = loaded.default;
		if (!Hls.isSupported()) {
			native();
			return;
		}
		const hls = new Hls();
		detach = () => hls.destroy();
		hls.on(Hls.Events.MANIFEST_PARSED, onReady);
		hls.loadSource(playlist);
		hls.attachMedia(el);
	};

	void start();
	return () => {
		stopped = true;
		detach();
	};
}
