<script lang="ts">
	import { StickerPicker } from '@atmo-dev/kit/stickers';
	import { getLibrary } from './picker.ts';
	import { pin, type Pin, type Provider } from './records.ts';
	import { chooseStarter, localPrefix, starters } from './starters.ts';

	let {
		onselect,
		onupload,
		onfile
	}: {
		onselect: (pin: Pin) => void;
		onupload: () => void;
		onfile: (file: File) => void;
	} = $props();
	const library = getLibrary()();
	const provider: Provider = async (request) => {
		const { query, cursor, signal, source } = request;
		if (source !== 'explore') return library ? library(request) : { items: [] };
		const local = cursor ? [] : starters(query);
		const params = new URLSearchParams({ q: query.slice(0, 160), start: cursor ?? '0' });
		try {
			const response = await fetch(`/api/stickers?${params}`, {
				signal,
				credentials: 'omit',
				redirect: 'error'
			});
			if (!response.ok) throw new Error('Explore unavailable');
			const page: Awaited<ReturnType<Provider>> = await response.json();
			return { items: [...page.items, ...local], cursor: page.cursor };
		} catch (error) {
			if (!local.length || signal.aborted) throw error;
			return { items: local };
		}
	};
</script>

<StickerPicker
	{provider}
	sources={library ? ['explore', 'saved', 'created'] : ['explore']}
	{onupload}
	onselect={(selection) => {
		if (selection.uri.startsWith(localPrefix)) return chooseStarter(selection.uri, onfile);
		const ref = pin(selection);
		if (ref) onselect(ref);
	}}
/>
