<script lang="ts">
	// A links column: one element per row, as the published page draws it. Rows are reordered by
	// their handle or with the arrow keys; the dashed row adds one.
	import { Icon } from '@atmo-dev/kit';
	import { Ellipsis, GripVertical, Plus, Link, X } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Leaf as LeafView } from '#lib/page/types.ts';
	import { sectionLook } from '#lib/page/section-look.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import Leaf from './Leaf.svelte';
	import TextScale from './TextScale.svelte';
	import FeedRow from './FeedRow.svelte';
	import ListSurface from '#lib/atmo/view/ListSurface.svelte';
	import { flip } from 'svelte/animate';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { controlsFor } from './controls.ts';
	import { kindOf, type Cell } from '../document.ts';
	import { dragReorder } from './reorder.ts';
	import { trackTransfer } from '../compose-drag.ts';

	let {
		ed,
		section,
		leaves,
		touch,
		onslot,
		onkey
	}: {
		ed: EditorState;
		section: PageNode;
		leaves: Map<string, LeafView | null>;
		touch: boolean;
		onslot: (section: PageNode, cell: Cell, quick?: 'link') => void;
		onkey: (event: KeyboardEvent, node: PageNode) => boolean;
	} = $props();

	let preview = $state.raw<PageNode[]>();
	let rows = $derived(preview ?? section.children ?? []);
	let narrow = $derived((sectionLook(section).width ?? section.style?.width) === 'narrow');
	let dragging = $state<string | null>(null);
	let duration = $derived(prefersReducedMotion.current ? 0 : 190);
	// FLIP remembers the size before a drag. Only animate reordering, never
	// scale rows back to that stale width when the section preset commits.
	const reorder: typeof flip = (element, boxes, options) =>
		boxes.from.width === boxes.to.width ? flip(element, boxes, options) : { duration: 0 };
	let views = $state<Record<string, Leaf>>({});
	const handle =
		'absolute z-10 grid size-8 place-items-center rounded-full border border-base-300 bg-base-50 text-base-950 dark:border-base-700 dark:bg-base-900 dark:text-base-50';

	function keys(event: KeyboardEvent, node: PageNode) {
		if (event.target !== event.currentTarget || event.isComposing || event.defaultPrevented) return;
		if (editText(node.id, event) || onkey(event, node)) return;
		const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!by || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		ed.moveChild(node, by);
		requestAnimationFrame(() =>
			document.querySelector<HTMLElement>(`[data-node="${node.id}"]`)?.focus()
		);
	}
	export function editText(id: string, event?: KeyboardEvent) {
		return views[id]?.edit(event);
	}
</script>

<div data-list-rows class="relative mx-auto flex flex-col gap-3">
	{#each rows as node, index (node.id)}
		{@const selected = ed.selected === node.id}
		{@const leaf = leaves.get(node.id) ?? null}
		{@const social = leaf?.body.kind === 'social'}
		{@const feed = ed.cardFeed(node)}
		<!-- Narrow sections reserve an extra rem per side for editing. Give it back to
		     social rows so icons wrap at the same width as the published list. -->
		<div
			data-row
			class={[
				'group/row relative',
				social && narrow && 'max-lg:-mx-4',
				dragging === node.id && 'z-20'
			]}
			animate:reorder={{ duration, easing: cubicOut }}
			in:fly={{ y: 8, duration, easing: cubicOut }}
		>
			<!-- A native target prevents touch hit testing from snapping to the adjacent row button. -->
			<button
				type="button"
				tabindex="-1"
				aria-hidden="true"
				class={[
					'text-base-500 absolute top-1/2 grid h-9 -translate-y-1/2 cursor-grab touch-none place-items-center',
					social ? '-left-4 w-4' : '-left-6 w-5',
					!selected && !touch && 'opacity-0 group-hover/row:opacity-100'
				]}
				onpointerdown={(event) => {
					if (event.button !== 0 || dragging) return;
					dragging = node.id;
					dragReorder(
						event,
						index,
						(from, to) => {
							const next = [...rows];
							next.splice(to, 0, ...next.splice(from, 1));
							preview = next;
						},
						(cancel) => {
							const to = rows.findIndex((n) => n.id === node.id);
							preview = undefined;
							dragging = null;
							const source = ed.find(node.id);
							if (!cancel && source?.parent?.id === section.id && to !== source.index)
								ed.moveChild(node, to - source.index);
						},
						trackTransfer(ed, node.id, event.currentTarget)
					);
				}}
			>
				<Icon img={GripVertical} size={16} />
			</button>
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
					dragging === node.id && 'shadow-xl motion-safe:scale-[1.025]',
					selected && 'outline-2'
				]}
				onclick={(event) => {
					event.stopPropagation();
					ed.select(node.id);
				}}
				onkeydown={(event) => keys(event, node)}
			>
				{#if feed && (leaf?.body.kind === 'fallback' || (leaf?.body.kind === 'list' && !leaf.body.entries?.length && !leaf.body.events))}
					<FeedRow
						{feed}
						guest={!ed.publications}
						edit={() => {
							ed.select(node.id);
							ed.openFeed(feed, node);
						}}
					/>
				{:else}
					<ListSurface {leaf} editing={!social}>
						<Leaf
							bind:this={views[node.id]}
							{ed}
							{node}
							{leaf}
							section={{ kind: kindOf(section) }}
						/>
					</ListSurface>
				{/if}
				{#if selected}<button
						type="button"
						data-remove
						aria-label="Delete {ed.nameOf(node)}"
						class={[handle, '-top-3 -left-3 cursor-pointer hover:text-red-500']}
						onclick={(event) => {
							event.stopPropagation();
							ed.remove(node.id);
						}}
					>
						<Icon img={X} size={16} />
					</button>{/if}
				{#if selected && controlsFor(ed.typeOf(node), false).text}
					<TextScale {ed} {node} row preview={(size) => views[node.id]?.previewSize(size)} />
				{/if}
				{#if selected && (feed || controlsFor(ed.typeOf(node), false).settings)}
					<button
						type="button"
						aria-label="Settings"
						data-settings-button
						aria-expanded={ed.settingsOpen}
						class={[handle, '-top-3 -right-3 cursor-pointer']}
						onclick={(event) => {
							event.stopPropagation();
							ed.settingsOpen = !ed.settingsOpen;
						}}
					>
						<Icon img={Ellipsis} size={15} />
					</button>
				{/if}
			</div>
		</div>
	{/each}
	<div class="grid grid-cols-2 gap-2">
		{#each ['link', 'card'] as action (action)}
			<button
				type="button"
				data-free
				aria-label={action === 'link' ? 'Add link' : 'Add a card'}
				class="border-base-400/80 text-base-600 hover:border-accent-600 hover:text-accent-700 hover:bg-accent-500/5 dark:border-base-600 dark:text-base-400 dark:hover:border-accent-400 dark:hover:text-accent-300 focus-visible:outline-accent-500 flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed text-sm font-medium transition-colors"
				onclick={(event) => {
					event.stopPropagation();
					onslot(
						section,
						{ x: 0, y: 0, width: 1, height: 1 },
						action === 'link' ? 'link' : undefined
					);
				}}
			>
				<Icon img={action === 'link' ? Link : Plus} size={17} />{action === 'link'
					? 'Add a link'
					: 'Add a card'}
			</button>
		{/each}
	</div>
</div>
