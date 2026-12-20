import { hydrate } from 'svelte';
import MapView from '#lib/page/cards/atlas/MapView.svelte';
import { PAGE_HOST } from '#lib/page/context.ts';

// The same initial markup and settings as the Vitest SSR fixture. A hydration
// mismatch must not silently recover by replacing the server's image.
const target = document.querySelector('main')!;
const image = target.querySelector('img');
hydrate(MapView, {
	target,
	recover: false,
	context: new Map([
		[
			PAGE_HOST,
			{
				did: 'did:example:site',
				blobUrl: (_did: string, blob: { ref: { $link: string } }) =>
					`https://cdn.example/${blob.ref.$link}`
			}
		]
	]),
	props: {
		node: { id: 'n', kind: 'leaf' },
		data: { settings: JSON.parse(target.dataset.settings!) },
		live: undefined,
		editing: false
	}
});
target.dataset.hydrated = String(image === target.querySelector('img'));
