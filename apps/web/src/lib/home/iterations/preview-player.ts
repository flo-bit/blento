import { connectTracks } from '#lib/atmo/view/tracks.ts';

export function previewPlayer(root: HTMLElement) {
	const list = root.querySelector<HTMLElement>('#preview-tracks');
	if (!list) return;
	const cover = root.querySelector<HTMLButtonElement>(
		'#preview-release [data-flip-id="preview-orbit"] .card-inner > button:has(> img)'
	);
	return connectTracks(list, cover, true);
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
