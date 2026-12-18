<script lang="ts">
	import type { PageNode } from '@atmo-dev/kit/page';
	import { Icon, Menu, MenuItem } from '@atmo-dev/kit';
	import { Check, ChevronDown } from '@sketchyicons/svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import { gallerySources, readFeed, type Presentation } from '../../page/feed.ts';
	import FeedSettings from './FeedSettings.svelte';
	import GrainSource from './GrainSource.svelte';
	import Sheet from './Sheet.svelte';
	import { grainChild } from '../integrations.ts';
	let { ed, section }: { ed: EditorState; section: PageNode } = $props();
	const feed = $derived(readFeed(section));
	const grain = $derived(grainChild(section));
	const layouts: Record<Presentation, string> = {
		stack: 'List',
		grid: 'Grid',
		gallery: 'Gallery',
		carousel: 'Carousel',
		headlines: 'Titles'
	};
	const current = $derived(feed?.presentation ?? 'stack');
	const control =
		'inline-flex h-full shrink-0 cursor-pointer items-center justify-center gap-1 rounded-full px-2 text-xs font-medium hover:bg-current/10';
	const names = { posts: 'Bluesky', blog: 'Articles', events: 'Events', rss: 'RSS' };
	let editing = $state.raw<{ anchor: HTMLElement; node: PageNode }>();
	function open(event: MouseEvent) {
		event.stopPropagation();
		editing = { anchor: event.currentTarget as HTMLElement, node: section };
	}
	function close() {
		editing = undefined;
	}
	const owner = $derived(ed.publications ? ed.did : undefined);
</script>

{#if feed}
	<Menu label="Layout">
		{#snippet trigger({ props })}<button
				{...props}
				type="button"
				class={control}
				aria-label="Layout: {layouts[current]}"
			>
				{layouts[current]}
				<Icon img={ChevronDown} size={12} />
			</button>{/snippet}
		{#each Object.entries(layouts) as [key, label] (key)}
			{#if (key !== 'headlines' || !feed.sources.some((s) => s.kind === 'posts')) && (key !== 'gallery' || gallerySources(feed.sources))}
				<MenuItem
					onselect={() => {
						if (!feed) return;
						const error = ed.editFeed(section, { ...feed, presentation: key as Presentation });
						if (error) ed.say(error);
					}}
				>
					{label}
					{#if key === current}<span class="ml-auto" aria-hidden="true">
							<Icon img={Check} size={16} />
						</span>{/if}
				</MenuItem>
			{/if}
		{/each}
	</Menu>
	{#if editing}
		<FeedSettings
			anchor={editing.anchor}
			{feed}
			creating={false}
			section
			ownerDid={owner}
			owner={owner ? 'My account' : undefined}
			publications={ed.publications}
			oncancel={close}
			onsave={(next) => {
				if (!editing || ed.find(section.id)?.node !== editing.node)
					return 'This section changed. Open it again.';
				const error = ed.editFeed(section, next);
				if (!error) close();
				return error;
			}}
		/>
	{/if}
	<button type="button" class={control} data-source-button onclick={open}>
		{feed.sources.length === 1 ? names[feed.sources[0].kind] : 'Sources'}
	</button>
{:else if grain}
	{#if editing}
		<Sheet
			title="Grain"
			anchor={editing.anchor}
			bind:open={
				() => true,
				(value) => {
					if (!value) close();
				}
			}
		>
			{#if editing.node === section}<GrainSource {ed} node={grain} onclose={close} />{:else}<p
					role="alert"
				>
					This section changed. Open it again.
				</p>{/if}
		</Sheet>
	{/if}
	<button
		type="button"
		class={control}
		data-settings={section.id}
		onclick={(event) => {
			event.stopPropagation();
			ed.select(section.id, true);
		}}
	>
		Gallery <Icon img={ChevronDown} size={12} />
	</button>
	<button type="button" class={control} data-source-button onclick={open}>Grain</button>
{/if}
