<script lang="ts">
	import type { PageNode } from '@atmo-dev/kit/page';
	import { Icon } from '@atmo-dev/kit';
	import { ChevronDown, PenLine } from '@sketchyicons/svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import { layoutsFor, readFeed } from '../../page/feed.ts';
	import GrainSource from './GrainSource.svelte';
	import LayoutPicker, { layoutNames } from './LayoutPicker.svelte';
	import Sheet from './Sheet.svelte';
	import SourceEditor from './SourceEditor.svelte';
	import SourceLogo from './SourceLogo.svelte';
	import { grainChild } from '../integrations.ts';
	import { sourceKinds, sourcesDescription, sourcesLabel } from '../source-labels.ts';
	import { sourceNames } from '../source-names.svelte.ts';
	let { ed, section }: { ed: EditorState; section: PageNode } = $props();
	const feed = $derived(readFeed(section));
	const grain = $derived(grainChild(section));
	const current = $derived(feed?.presentation ?? 'stack');
	const ownerDid = $derived(ed.publications ? ed.did : undefined);
	const known = $derived(
		feed ? sourceNames(feed.sources, ed.ownerHandle, ownerDid, ed.publications) : {}
	);
	const control =
		'inline-flex h-full min-w-0 shrink cursor-pointer items-center justify-center gap-1 rounded-full px-2 text-xs font-medium hover:bg-current/10';
	// Which popover is open, for which section. Its target is checked again on every edit.
	let open = $state.raw<{ anchor: HTMLElement; what: 'layout' | 'source'; id: string }>();
	function show(event: MouseEvent, what: 'layout' | 'source') {
		event.stopPropagation();
		const anchor = event.currentTarget as HTMLElement;
		open = open?.what === what ? undefined : { anchor, what, id: section.id };
	}
	function close() {
		open = undefined;
	}
</script>

{#snippet popover(title: string, body: import('svelte').Snippet)}
	{#if open}
		<Sheet
			{title}
			anchor={open.anchor}
			toggleAnchor
			align="start"
			bind:open={
				() => true,
				(value) => {
					if (!value) close();
				}
			}
		>
			{@render body()}
		</Sheet>
	{/if}
{/snippet}

{#if feed}
	<button
		type="button"
		class={[control, 'shrink-0']}
		aria-label="Layout: {layoutNames[current]}"
		aria-haspopup="dialog"
		aria-expanded={open?.what === 'layout'}
		data-layout-button
		onclick={(event) => show(event, 'layout')}
	>
		{layoutNames[current]}
		<Icon img={ChevronDown} size={12} />
	</button>
	<button
		type="button"
		class={[control, 'source']}
		title="Edit source"
		aria-label={sourcesDescription(feed.sources, known)}
		aria-haspopup="dialog"
		aria-expanded={open?.what === 'source'}
		data-source-button
		onclick={(event) => show(event, 'source')}
	>
		<SourceLogo kinds={sourceKinds(feed.sources)} size={13} />
		<span class="grid max-w-[9rem] min-w-0 max-sm:max-w-[6.5rem]">
			<span class="summary col-start-1 row-start-1 truncate">
				{sourcesLabel(feed.sources, known)}
			</span>
			<span class="hint col-start-1 row-start-1 truncate">Edit source</span>
		</span>
		<Icon img={PenLine} size={12} class="shrink-0" />
	</button>
	{#if open?.what === 'layout'}
		{#snippet layouts()}
			<LayoutPicker
				entries={ed.listEntries?.(section.id)}
				options={layoutsFor(feed!.sources)}
				{current}
				onselect={(presentation) => {
					const node = ed.find(open?.id ?? '')?.node;
					const now = node && readFeed(node);
					if (!node || !now) return close();
					const error = ed.editFeed(node, { ...now, presentation });
					if (error) ed.say(error);
				}}
			/>
		{/snippet}
		{@render popover('Layout', layouts)}
	{:else if open?.what === 'source'}
		{#snippet sources()}
			<SourceEditor {ed} id={open!.id} onclose={close} />
		{/snippet}
		{@render popover('Sources', sources)}
	{/if}
{:else if grain}
	{#if open}
		{#snippet gallery()}
			{#if ed.find(open!.id)?.node === section}<GrainSource {ed} node={grain!} onclose={close} />
			{:else}<p role="alert">This section changed. Open it again.</p>{/if}
		{/snippet}
		{@render popover('Grain', gallery)}
	{/if}
	<button
		type="button"
		class={[control, 'shrink-0']}
		data-settings={section.id}
		aria-label="Layout: Gallery"
		onclick={(event) => {
			event.stopPropagation();
			ed.select(section.id, true);
		}}
	>
		Gallery <Icon img={ChevronDown} size={12} />
	</button>
	<button
		type="button"
		class={control}
		title="Edit source"
		aria-label="Source: Grain"
		data-source-button
		onclick={(event) => show(event, 'source')}
	>
		<SourceLogo kinds={['grain']} size={13} />Grain<Icon img={PenLine} size={12} />
	</button>
{/if}

<style>
	.source:not(:hover, :focus-visible) .hint,
	.source:is(:hover, :focus-visible) .summary {
		visibility: hidden;
	}
</style>
