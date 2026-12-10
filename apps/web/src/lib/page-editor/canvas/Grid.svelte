<script lang="ts">
	// A cards section: the published grid (8 columns, square rows), with free places shown as
	// dashed slots that add an element there. Elements are dragged and resized from their corner
	// with a mouse; on touch a selected one gets a move handle and the size buttons in the bar.
	// Arrow keys move, Shift and arrow keys resize. Every move is one `setCell` transaction, so a
	// drag is one undo step and the core fixes collisions and mirrors the other arrangement.
	import { Icon } from '@atmo-dev/kit';
	import { Ellipsis, Move, MoveDiagonal2, Plus } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Leaf as LeafView } from '#lib/page/types.ts';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import { cellOf, type Cell } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import Leaf from './Leaf.svelte';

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
		onslot: (section: PageNode, cell: Cell) => void;
		onkey: (event: KeyboardEvent, node: PageNode) => boolean;
	} = $props();

	const COLS = 8;
	let width = $state(0);
	let wide = $derived(ed.arrangement === 'wide');
	// The published grid's margins (`#lib` margin / mobileMargin, as `GridBaseCard` draws it).
	let gap = $derived(wide ? 32 : 24);
	let unit = $derived(width / COLS);
	let cards = $derived(section.children ?? []);
	let cells = $derived(cards.map((node) => cellOf(node, ed.arrangement)));
	let dragging = $state<string | null>(null);
	let views = $state<Record<string, Leaf>>({});

	const hit = (a: Cell, b: Cell) =>
		a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
	// An empty grid shows a few places of different sizes, so it reads as blocks to arrange.
	let starters = $derived.by(() => {
		if (cards.length || dragging) return [];
		return wide
			? [
					{ x: 0, y: 0, width: 2, height: 2 },
					{ x: 2, y: 0, width: 4, height: 2 },
					{ x: 6, y: 0, width: 2, height: 2 }
				]
			: [
					{ x: 0, y: 0, width: 4, height: 4 },
					{ x: 4, y: 0, width: 4, height: 4 },
					{ x: 0, y: 4, width: 8, height: 4 }
				];
	});
	let step = $derived(wide ? 1 : 2);
	let cardRows = $derived(Math.max(0, ...cells.map((cell) => cell.y + cell.height)));
	let rows = $derived(
		Math.max(
			cardRows + (dragging ? step * 2 : 0),
			...starters.map((cell) => cell.y + cell.height),
			cards.length ? cardRows + (touch ? 0 : step) : 0
		)
	);
	/** Free places, one per `step` cells. */
	let free = $derived.by(() => {
		if (!cards.length) return [];
		const list: Cell[] = [];
		for (let y = 0; y < rows; y += step)
			for (let x = 0; x < COLS; x += step) {
				const cell = { x, y, width: step, height: step };
				if (!cells.some((other) => hit(other, cell))) list.push(cell);
			}
		return list;
	});
	const box = (cell: Cell, inset = gap / 2) =>
		`left:${cell.x * unit + inset}px;top:${cell.y * unit + inset}px;width:${cell.width * unit - inset * 2}px;height:${cell.height * unit - inset * 2}px`;

	function gesture(event: PointerEvent, node: PageNode, mode: 'move' | 'resize') {
		if (event.button !== 0) return;
		const onHandle = !!(event.currentTarget as HTMLElement).dataset.handle;
		// A finger on the card itself scrolls the page; its handle moves it.
		if (touch && !onHandle) return;
		const target = event.target as HTMLElement;
		if (target.closest('[contenteditable=true], input, textarea, [data-inline]') && !onHandle)
			return;
		if (onHandle) event.preventDefault();
		event.stopPropagation();
		const start = { x: event.clientX, y: event.clientY };
		const from = cellOf(node, ed.arrangement);
		const type = ed.typeOf(node);
		const resizable = type?.size?.resizable !== false;
		let tx: ReturnType<typeof ed.core.transaction> | null = null;
		let last = JSON.stringify(from);
		const onMove = (move: PointerEvent) => {
			const dx = (move.clientX - start.x) / ed.zoom;
			const dy = (move.clientY - start.y) / ed.zoom;
			if (!dragging && Math.hypot(dx, dy) < 5) return;
			if (mode === 'resize' && !resizable) return;
			dragging = node.id;
			tx ??= ed.core.transaction();
			const sx = Math.round(dx / unit);
			const sy = Math.round(dy / unit);
			const next: Cell =
				mode === 'move'
					? {
							...from,
							x: Math.max(0, Math.min(COLS - from.width, from.x + sx)),
							y: Math.max(0, from.y + sy)
						}
					: {
							...from,
							width: Math.max(1, Math.min(COLS - from.x, from.width + sx)),
							height: Math.max(1, from.height + sy)
						};
			const key = JSON.stringify(next);
			if (key === last) return;
			last = key;
			ed.setCell(node.id, next, tx);
		};
		const stop = () => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', stop);
			window.removeEventListener('pointercancel', stop);
			tx?.commit();
			// The click that ends a drag is not a selection.
			if (dragging) setTimeout(() => (dragging = null));
		};
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', stop);
		window.addEventListener('pointercancel', stop);
	}
	function keys(event: KeyboardEvent, node: PageNode) {
		if (event.target !== event.currentTarget || onkey(event, node)) return;
		const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
			event.key
		];
		if (!move || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		ed.nudge(node, move[0], move[1], event.shiftKey);
	}
	const handle =
		'absolute z-10 grid size-(--handle) place-items-center rounded-full border border-base-300 bg-base-50 text-base-950 touch-none dark:border-base-700 dark:bg-base-900 dark:text-base-50';
	const slot =
		'absolute grid cursor-pointer place-items-center rounded-card border border-dashed border-base-400 text-base-500 outline-offset-2 outline-accent-600 hover:border-accent-600 hover:text-accent-700 focus-visible:outline-2 dark:border-base-600 dark:text-base-400 dark:outline-accent-400 dark:hover:border-accent-400 dark:hover:text-accent-300';

	export function editText(id: string) {
		views[id]?.edit();
	}
</script>

<div
	bind:clientWidth={width}
	class="@container/grid relative"
	style:--handle="{32 / ed.zoom}px"
	style:height="{rows * unit}px"
>
	{#if width}
		{#each starters as cell, index (`${cell.x}-${cell.y}`)}
			<button
				type="button"
				data-free
				aria-label="Add here"
				class={slot}
				style={box(cell)}
				onclick={(event) => {
					event.stopPropagation();
					onslot(section, cell);
				}}
			>
				{#if index === 0}<Icon img={Plus} size={22 / ed.zoom} />{/if}
			</button>
		{/each}
		{#each free as cell (`${cell.x}-${cell.y}`)}
			<button
				type="button"
				data-free
				tabindex="-1"
				aria-label="Add here"
				class={[
					slot,
					dragging
						? 'pointer-events-none opacity-50'
						: touch
							? 'opacity-40'
							: 'opacity-0 hover:opacity-100 focus-visible:opacity-100'
				]}
				style={box(cell, 6)}
				onclick={(event) => {
					event.stopPropagation();
					onslot(section, cell);
				}}
			>
				{#if !dragging}<Icon img={Plus} size={16 / ed.zoom} />{/if}
			</button>
		{/each}
	{/if}
	{#each cards as node (node.id)}
		{@const selected = ed.selected === node.id}
		{@const leaf = leaves.get(node.id) ?? null}
		<div
			data-node={node.id}
			role="button"
			tabindex="0"
			aria-pressed={selected}
			aria-label={ed.nameOf(node)}
			class={[
				'group/card rounded-card outline-accent-600 dark:outline-accent-400 absolute outline-offset-2 select-none focus-visible:outline-2',
				selected && 'outline-2',
				dragging === node.id
					? 'z-20 cursor-grabbing opacity-90'
					: 'transition-all duration-150 motion-reduce:transition-none',
				!touch && 'cursor-grab'
			]}
			style={box(cellOf(node, ed.arrangement))}
			onpointerdown={(event) => gesture(event, node, 'move')}
			onclick={(event) => {
				event.stopPropagation();
				if (!dragging) ed.select(node.id);
			}}
			onkeydown={(event) => keys(event, node)}
		>
			<div
				class="pointer-events-auto size-full"
				style:container-name="card"
				style:container-type="size"
			>
				{#if leaf}
					<BaseCard
						item={{ ...leaf.item, cardData: { ...leaf.item.cardData, label: undefined } }}
						style={leaf.style}
					>
						<Leaf bind:this={views[node.id]} {ed} {node} {leaf} armed={!touch || selected} />
						{#if node.label}
							<div
								class="card-label text-base-900 dark:text-base-50 bg-base-200/50 dark:bg-base-900/50 absolute top-2 left-2 z-30 max-w-[calc(100%-1rem)] rounded-xl p-1 px-2 text-base font-semibold backdrop-blur-md"
							>
								{node.label}
							</div>
						{/if}
					</BaseCard>
				{:else}
					<Leaf bind:this={views[node.id]} {ed} {node} {leaf} armed={!touch || selected} />
				{/if}
			</div>
			{#if selected && !touch && !ed.settingsOpen}
				<button
					type="button"
					aria-label="Settings"
					data-settings-button
					class={[handle, '-top-3 -right-3 cursor-pointer']}
					onpointerdown={(event) => event.stopPropagation()}
					onclick={(event) => {
						event.stopPropagation();
						ed.settingsOpen = true;
					}}
				>
					<Icon img={Ellipsis} size={15 / ed.zoom} />
				</button>
			{/if}
			{#if touch}
				{#if selected}
					<span
						data-handle="move"
						aria-hidden="true"
						class={[handle, '-top-3 -left-3']}
						onpointerdown={(event) => gesture(event, node, 'move')}
					>
						<Icon img={Move} size={15 / ed.zoom} />
					</span>
				{/if}
			{:else if ed.typeOf(node)?.size?.resizable !== false}
				<span
					data-handle="resize"
					aria-hidden="true"
					class={[
						handle,
						'-right-3 -bottom-3 cursor-nwse-resize',
						!selected && 'hidden group-hover/card:grid'
					]}
					onpointerdown={(event) => gesture(event, node, 'resize')}
				>
					<Icon img={MoveDiagonal2} size={15} />
				</span>
			{/if}
		</div>
	{/each}
</div>
