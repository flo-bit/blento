<script lang="ts">
	import { sortItems } from '#lib/helpers/items.ts';
	import GridBaseCard from '#lib/cards/_base/BaseCard/GridBaseCard.svelte';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import type { Flow, Grid, Leaf } from '#lib/page/types.ts';
	import type { Component } from 'svelte';
	import type { ViewProps } from '#lib/page-blocks/types.ts';
	import { blocks, isBlock } from '#lib/page/blocks.ts';
	import { sectionOf } from '#lib/page/sections.ts';
	import Board from './Board.svelte';
	import CanvasView from './CanvasView.svelte';
	import Body from './Body.svelte';
	import Row from './Row.svelte';
	import ListSurface from './ListSurface.svelte';
	import ListBox from '#lib/page-blocks/card/ListBox.svelte';
	import { listBox } from '#lib/page-blocks/card/model.ts';
	import Self from './Section.svelte';

	let {
		node,
		isMobile,
		nested = false,
		solo = false
	}: {
		node: Grid | Flow | Leaf;
		isMobile: boolean;
		nested?: boolean;
		/** The page's only section: a Canvas then owns the wheel and every finger. */
		solo?: boolean;
	} = $props();

	const views = import.meta.glob<Component<ViewProps>>('../../page-blocks/*/View.svelte', {
		eager: true,
		import: 'default'
	});
	const section = $derived(sectionOf(node));
	const View = $derived(
		isBlock(section.kind)
			? views[`../../page-blocks/${blocks[section.kind].family}/View.svelte`]
			: undefined
	);
	const narrow = 'mx-auto w-full max-w-xl';
</script>

{#snippet heading(label: string | undefined)}
	{#if label}
		<h2 class="section-heading text-base-900 dark:text-base-50 px-2 pb-3 text-lg font-semibold">
			{label}
		</h2>
	{/if}
{/snippet}

{#if node.type === 'grid' && node.placed && !node.board && node.sectionKind !== 'canvas'}
	{@const phoneGrid = isMobile || node.width === 'narrow'}
	{@const height = node.children.reduce(
		(max, { item }) => Math.max(max, phoneGrid ? item.mobileY + item.mobileH : item.y + item.h),
		0
	)}
	{#if node.label}
		<div class="px-4 pt-6 lg:px-10">{@render heading(node.label)}</div>
	{/if}
	<div
		id={node.id}
		class={[
			'@container/grid relative col-span-3 px-2 pt-4 pb-8 lg:px-8 lg:pt-8',
			node.width === 'narrow' && narrow
		]}
	>
		{#each node.children.toSorted((a, b) => sortItems(a.item, b.item)) as leaf (leaf.id)}
			<GridBaseCard item={leaf.item} style={leaf.style}>
				<Body {leaf} {section} />
			</GridBaseCard>
		{/each}
		<div style="height: {(height / 8) * 100}cqw;"></div>
	</div>
{:else if node.type === 'grid' && !node.board && node.sectionKind !== 'canvas'}
	<div id={node.id} class={['px-4 pt-6 pb-8 lg:px-10', node.width === 'narrow' && narrow]}>
		{@render heading(node.label)}
		<div class="@container/grid">
			<div
				class={['cells', node.rows === 'square' && 'square']}
				style="--cols: {node.columns.narrow}; --cols-wide: {node.columns.wide}"
			>
				{#each node.children as leaf (leaf.id)}
					<div
						class="cell"
						style="--w: {leaf.span?.narrow[0] ?? 1}; --h: {leaf.span?.narrow[1] ?? 1}; --ww: {leaf
							.span?.wide[0] ?? 1}; --wh: {leaf.span?.wide[1] ?? 1}; {leaf.style ?? ''}"
					>
						<BaseCard item={leaf.item}>
							<Body {leaf} {section} />
						</BaseCard>
					</div>
				{/each}
			</div>
		</div>
	</div>
{:else if node.type === 'flow' && isBlock(section.kind) && View}
	<div
		id={node.id}
		class={[
			// A full-bleed card is the section: no inset of its own.
			!(section.kind === 'card' && node.options?.frame === 'bleed') && 'px-4 pt-6 pb-8 lg:px-10',
			node.width === 'narrow' && narrow
		]}
	>
		<View
			kind={section.kind}
			id={node.id}
			options={node.options ?? {}}
			items={node.children.filter((child): child is Leaf => child.type === 'leaf')}
			{isMobile}
		/>
	</div>
{:else if node.type === 'flow'}
	<div
		id={node.id}
		class={[!nested && 'px-4 pt-6 pb-8 lg:px-10', !nested && node.width === 'narrow' && narrow]}
	>
		{@render heading(node.label)}
		<div
			class={[
				'flex gap-3',
				node.horizontal ? 'flex-row items-center' : 'flex-col',
				node.wrap && 'flex-wrap',
				node.align === 'center' && 'justify-center',
				node.align === 'end' && 'justify-end'
			]}
		>
			{#each node.children as child (child.id)}
				{@const framed =
					!nested &&
					!node.horizontal &&
					section.kind === 'links' &&
					child.type === 'leaf' &&
					child.body.kind === 'card' &&
					listBox(child.item.cardType)}
				{#if child.type === 'leaf' && !framed}
					<ListSurface leaf={child}>
						<Row leaf={child} {section} />
					</ListSurface>
				{:else if child.type !== 'leaf' && child.type !== 'profile'}
					<Self node={child} {isMobile} nested />
				{:else if child.type === 'leaf'}
					<ListBox leaf={child} />
				{/if}
			{/each}
		</div>
	</div>
{:else if node.type === 'grid'}
	<!-- Last, so the markup of every other section keeps its block numbers. -->
	{@const Free = node.sectionKind === 'canvas' ? CanvasView : Board}
	<Free {node} {solo} />
{:else}
	<div
		id={node.id}
		class={[
			section.kind === 'text' ? 'text-section pt-6 pb-8' : 'px-4 pt-6 pb-8 lg:px-10',
			node.width === 'narrow' && narrow
		]}
	>
		<Row leaf={node} {section} />
	</div>
{/if}

<style>
	.cells {
		display: grid;
		gap: 1rem;
		grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
		grid-auto-rows: minmax(11rem, auto);
	}
	.cell {
		position: relative;
		container-name: card;
		container-type: inline-size;
		grid-column: span min(var(--w), var(--cols));
		grid-row: span var(--h);
	}
	.cells.square {
		grid-auto-rows: auto;
	}
	.cells.square .cell {
		container-type: size;
		aspect-ratio: var(--w) / var(--h);
	}
	@container grid (width >= 42rem) {
		.cells {
			grid-template-columns: repeat(var(--cols-wide), minmax(0, 1fr));
		}
		.cell {
			grid-column: span min(var(--ww), var(--cols-wide));
			grid-row: span var(--wh);
		}
		.cells.square .cell {
			aspect-ratio: var(--ww) / var(--wh);
		}
	}
</style>
