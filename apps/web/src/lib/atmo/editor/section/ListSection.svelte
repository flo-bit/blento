<script lang="ts">
	/**
	 * A list section: pick what it shows (Bluesky posts, blog posts, events), how many, and, for
	 * blog posts, how (list, cards, compact). Bluesky posts look the same in every view. The entries below are read live, as the page will show them. A list
	 * of another source is shown as published, with its count and look kept.
	 */
	import { onMount } from 'svelte';
	import List from '../../view/List.svelte';
	import type { ListEntry } from '#lib/page/types.ts';
	import {
		COUNTS,
		hasViews,
		readList,
		setCount,
		setSource,
		setView,
		SOURCES,
		VIEWS,
		type ListState,
		type Source,
		type View
	} from '../lists.ts';
	import { previewList } from '../preview.remote.ts';
	import type { SectionEditorProps } from '../sections.ts';
	import Segmented from '../ui/Segmented.svelte';

	let { node, doc, view: published, onchange, onactivate }: SectionEditorProps = $props();

	// svelte-ignore state_referenced_locally
	let list: ListState = $state(readList(node));
	const publication = $derived(
		typeof doc.site.value.publication === 'string' ? doc.site.value.publication : undefined
	);

	let entries: ListEntry[] | null = $state(
		// svelte-ignore state_referenced_locally
		published?.type === 'leaf' && published.body.kind === 'list' ? published.body.entries : null
	);
	let loading = $state(false);
	let asked = 0;

	async function refresh() {
		if (!list.source) return;
		const ask = ++asked;
		loading = true;
		try {
			const result = await previewList({
				source: list.source,
				count: list.count ?? 5,
				view: list.view,
				publication: list.source === 'blog' ? publication : undefined
			});
			if (ask === asked) entries = result.entries;
		} catch {
			if (ask === asked) entries = [];
		} finally {
			if (ask === asked) loading = false;
		}
	}

	onMount(() => {
		if (entries === null) void refresh();
	});

	function change(edit: () => void, reload = true) {
		edit();
		list = readList(node);
		onchange();
		if (reload) void refresh();
	}

	const liveView = $derived(list.view === 'list' || !hasViews(list.source) ? undefined : list.view);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div id={node.id} data-section-editor="list" onfocusin={onactivate} onpointerdown={onactivate}>
	{#if list.source}
		<div class="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2">
			<Segmented
				label="Shows"
				options={SOURCES}
				value={list.source}
				onchange={(value: Source) =>
					change(() => setSource(node, value, { did: doc.did, publication }))}
			/>
			{#if hasViews(list.source)}
				<Segmented
					label="Look"
					options={VIEWS}
					value={list.view}
					onchange={(value: View) => change(() => setView(node, value), false)}
				/>
			{/if}
			<label class="text-base-600 dark:text-base-400 flex items-center gap-1.5 text-xs">
				<span class="sr-only">How many</span>
				<select
					class="field py-1! pr-7! pl-2! text-xs!"
					value={String(list.count ?? 5)}
					onchange={(event) => change(() => setCount(node, Number(event.currentTarget.value)))}
				>
					{#each COUNTS as count (count)}
						<option value={String(count)}>
							{count}
							{list.source === 'events' ? 'events' : 'posts'}
						</option>
					{/each}
				</select>
			</label>
		</div>
		<div class={['transition-opacity', loading && 'opacity-60']} aria-busy={loading}>
			{#if entries}
				<List {entries} view={liveView} />
			{/if}
		</div>
	{:else}
		<p class="text-base-600 dark:text-base-400 mb-4 text-sm">
			This list reads from a source the editor does not offer yet. It stays as it is.
		</p>
		{#if entries}
			<div inert><List {entries} /></div>
		{/if}
	{/if}
</div>
