<script lang="ts">
	// The same content-sized card in a List or one side of a Split. Its parent
	// owns placement and ordering; selection and inline editing work identically.
	import { Icon } from '@atmo-dev/kit';
	import { Ellipsis, X } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Leaf as LeafView } from '#lib/page/types.ts';
	import ListSurface from '#lib/atmo/view/ListSurface.svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import Leaf from './Leaf.svelte';
	import TextScale from './TextScale.svelte';
	import FeedRow from './FeedRow.svelte';
	import { feedMessage } from '../bridge.ts';
	import { controlsFor } from './controls.ts';

	let {
		ed,
		node,
		leaf,
		touch,
		dragging = false,
		onkey
	}: {
		ed: EditorState;
		node: PageNode;
		leaf: LeafView | null;
		touch: boolean;
		dragging?: boolean;
		onkey: (event: KeyboardEvent, node: PageNode) => void;
	} = $props();
	const selected = $derived(ed.selected === node.id);
	const controls = $derived(controlsFor(ed.typeOf(node), false));
	const feed = $derived(ed.cardFeed(node));
	let view = $state<Leaf>();
	const handle =
		'absolute z-10 grid size-8 place-items-center rounded-full border border-base-300 bg-base-50 text-base-950 dark:border-base-700 dark:bg-base-900 dark:text-base-50';
	// A finger needs more than the 32px that is drawn. Reach outwards only, so the
	// card's own controls under a corner keep their taps.
	const reach = $derived(
		touch
			? "before:absolute before:-top-2 before:bottom-0 before:place-self-stretch before:content-[''] "
			: ''
	);
	export function edit(event?: KeyboardEvent) {
		return view?.edit(event);
	}
	function keys(event: KeyboardEvent) {
		if (event.target !== event.currentTarget || event.isComposing || event.defaultPrevented) return;
		if (!edit(event)) onkey(event, node);
	}
</script>

<div
	data-node={node.id}
	data-sticker-card={node.id}
	role="button"
	tabindex="0"
	aria-pressed={selected}
	aria-label={ed.nameOf(node)}
	class={[
		'rounded-card outline-accent-600 dark:outline-accent-400 relative isolate outline-offset-2 focus-visible:outline-2 has-focus-visible:outline-2',
		'transition-[scale,box-shadow,outline-color] duration-150 select-none motion-reduce:transition-none',
		!touch && !dragging && 'hover:outline-accent-500/60 hover:outline-2',
		dragging && 'shadow-xl motion-safe:scale-[1.025]',
		selected && 'outline-2'
	]}
	onclick={(event) => {
		event.stopPropagation();
		ed.select(node.id, !!feed);
	}}
	onkeydown={keys}
>
	{#if feed && feedMessage(leaf)}
		<FeedRow
			{feed}
			guest={!ed.publications}
			message={feedMessage(leaf)}
			edit={() => {
				ed.select(node.id);
				ed.openFeed(feed, node);
			}}
		/>
	{:else}
		<ListSurface {leaf} editing={leaf?.body.kind !== 'social'}>
			<Leaf bind:this={view} {ed} {node} {leaf} section={{ kind: 'links' }} />
		</ListSurface>
	{/if}
	{#if selected && !ed.contentOnly}
		{#if feed}<span
				class="bg-base-50 dark:bg-base-900 pointer-events-none absolute -top-3 left-7 rounded-full px-2 py-1 text-xs"
			>
				{ed.nameOf(node)} group
			</span>{/if}
		<button
			type="button"
			data-remove
			aria-label={feed ? `Remove ${ed.nameOf(node)} group` : `Delete ${ed.nameOf(node)}`}
			title={feed ? 'Remove group' : undefined}
			class={[
				handle,
				'-top-3 -left-3 cursor-pointer hover:text-red-500',
				reach && [reach, 'before:right-0 before:-left-2']
			]}
			onclick={(event) => {
				event.stopPropagation();
				ed.remove(node.id);
			}}
		>
			<Icon img={X} size={16} />
		</button>
		{#if controls.text}
			<TextScale {ed} {node} row preview={(size) => view?.previewSize(size)} />
		{/if}
	{/if}
	{#if selected}
		{#if feed || (controls.settings && !controls.image)}
			<button
				type="button"
				aria-label="Settings"
				data-settings-button
				aria-expanded={ed.settingsOpen}
				class={[
					handle,
					'-top-3 -right-3 cursor-pointer',
					reach && [reach, 'before:-right-2 before:left-0']
				]}
				onclick={(event) => {
					event.stopPropagation();
					ed.settingsOpen = !ed.settingsOpen;
				}}
			>
				<Icon img={Ellipsis} size={15} />
			</button>
		{/if}
	{/if}
</div>
