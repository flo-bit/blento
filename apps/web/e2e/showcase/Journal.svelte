<script lang="ts">
	// The stock guest passes views: {} and never fetches a feed. Supply one
	// resolved PageView at the route boundary, not text cards or a modified editor.
	import { onMount } from 'svelte';
	import PageEditor from '#lib/page-editor/PageEditor.svelte';
	import { guestData, readTrial, trialWriter, type Trial } from '#lib/page-editor/guest.ts';
	import { leafOf } from '#lib/page-editor/bridge.ts';
	import { readFeed } from '#lib/page/feed.ts';
	import type { PageView } from '#lib/page-editor/load.server.ts';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { ListEntry } from '#lib/page/types.ts';
	const entries: ListEntry[] = [
		[
			'2026-12-03',
			'How long is a winter minute?',
			'I exposed the same fern every hour from nine until three. Only two prints came out blue.'
		],
		[
			'2026-11-18',
			'The shape of a missing leaf',
			'A caterpillar did the cutting for me. I kept the holes.'
		],
		[
			'2026-10-29',
			'Borrowing the kitchen sink',
			'A washing line, three shallow trays and an argument for printing small.'
		],
		[
			'2026-09-11',
			'A drawer of September grasses',
			'What survives the journey between a riverbank and a sheet of glass.'
		]
	].map(([date, title, description]) => ({
		kind: 'link',
		date: date + 'T12:00:00Z',
		title,
		description,
		href: `https://heldtolight.example/${date}`
	}));
	let trial = $state.raw<Trial>();
	let views = $state.raw<Record<string, PageView>>({});
	onMount(() => {
		void open();
	});
	async function open() {
		const saved = await readTrial();
		if (!saved) throw Error('Missing local draft');
		const home = saved.doc.pages[0];
		const list = (home.value.sections as PageNode[]).find((node) => node.id === 'journal');
		const feed = list && readFeed(list);
		if (list && feed?.sources[0]?.kind === 'blog') {
			const leaf = leafOf(list, saved.doc, undefined, undefined);
			if (leaf?.body.kind !== 'list') throw Error('Expected a live list');
			leaf.body.entries = entries.slice(0, Math.min(feed.count, feed.sources[0].count));
			views = {
				[home.rkey]: {
					data: guestData,
					atmo: {
						did: guestData.did,
						handle: guestData.handle,
						base: '',
						migrated: false,
						title: 'Held to light',
						description: '',
						theme: { css: '', attributes: {} },
						navigation: [],
						sections: [leaf],
						empty: false
					}
				}
			};
		}
		trial = saved;
	}
</script>

{#if trial}<PageEditor
		data={guestData}
		v3={{
			doc: trial.doc,
			views,
			write: false,
			base: '',
			guest: { failed: false, siteFiles: trial.siteFiles, writer: trialWriter(trial) }
		}}
	/>{/if}
