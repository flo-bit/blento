<script lang="ts">
	// A links column: one element per row, as the published page draws it. Rows are reordered by
	// their handle or with the arrow keys; the dashed row adds one.
	import { Icon } from '@atmo-dev/kit';
	import { GripVertical, Plus, Link } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Leaf as LeafView } from '#lib/page/types.ts';
	import { sectionLook } from '#lib/page/section-look.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import RowCard from './RowCard.svelte';
	import { flip } from 'svelte/animate';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import type { Cell } from '../document.ts';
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
	const actions = $derived(
		!ed.contentOnly
			? ['link', 'card']
			: rows.some((node) => ed.typeOf(node)?.cardType === 'link')
				? ['link']
				: []
	);
	let narrow = $derived((sectionLook(section).width ?? section.style?.width) === 'narrow');
	let dragging = $state<string | null>(null);
	let duration = $derived(prefersReducedMotion.current ? 0 : 190);
	// FLIP remembers the size before a drag. Only animate reordering, never
	// scale rows back to that stale width when the section preset commits.
	const reorder: typeof flip = (element, boxes, options) =>
		boxes.from.width === boxes.to.width ? flip(element, boxes, options) : { duration: 0 };
	let views = $state<Record<string, RowCard>>({});

	function keys(event: KeyboardEvent, node: PageNode) {
		if (onkey(event, node)) return;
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
		<!-- Narrow sections reserve an extra rem per side for editing. Give it back to
		     social rows so icons wrap at the same width as the published list. -->
		<div
			data-row
			class={[
				'group/row relative',
				social && narrow && 'max-lg:-mx-4',
				// Above the section's width grips, which would otherwise take a tap on its controls.
				(selected || dragging === node.id) && 'z-20'
			]}
			animate:reorder={{ duration, easing: cubicOut }}
			in:fly={{ y: 8, duration, easing: cubicOut }}
		>
			<!-- A native target prevents touch hit testing from snapping to the adjacent row button. -->
			<button
				hidden={ed.contentOnly}
				type="button"
				tabindex="-1"
				aria-hidden="true"
				class={[
					'text-base-500 absolute top-1/2 grid h-9 -translate-y-1/2 cursor-grab touch-none place-items-center',
					social ? '-left-4 w-4' : '-left-6 w-5',
					// The grip is drawn small; a finger gets the whole margin beside the row.
					touch &&
						"before:absolute before:-inset-y-1 before:right-0 before:-left-2 before:place-self-stretch before:content-['']",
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
			<RowCard
				bind:this={views[node.id]}
				{ed}
				{node}
				{leaf}
				{touch}
				dragging={dragging === node.id}
				onkey={keys}
			/>
		</div>
	{/each}
	{#if actions.length}<div class={['grid gap-2', !ed.contentOnly && 'grid-cols-2']}>
			{#each actions as action (action)}
				<button
					type="button"
					data-free
					aria-label={action === 'link' ? 'Add link' : 'Add content'}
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
						: 'Add content'}
				</button>
			{/each}
		</div>{/if}
</div>
