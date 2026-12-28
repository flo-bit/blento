<script lang="ts">
	// A cards section: the published grid (8 columns, square rows), with free places shown as
	// dashed slots that add an element there. Elements are dragged and resized from their corner
	// with a mouse; on touch a selected one gets a move handle and size presets in Settings.
	// Arrow keys move, Shift and arrow keys resize. Every move is one `setCell` transaction, so a
	// drag is one undo step and the core fixes collisions and mirrors the other arrangement.
	import { Icon } from '@atmo-dev/kit';
	import { Ellipsis, Move, MoveDiagonal2, Plus, Type, Image, X } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Leaf as LeafView } from '#lib/page/types.ts';
	import { sortItems } from '#lib/helpers/items.ts';
	import { isBoard, OPENING_ROWS } from '#lib/page/board.ts';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import { cellOf, kindOf, type Cell } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import Leaf from './Leaf.svelte';
	import TextScale from './TextScale.svelte';
	import { controlsFor } from './controls.ts';
	import { trackTransfer, swallowClick, swallowRelease, holdsHistory } from '../compose-drag.ts';
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import { boundsOf, dropOf, nudged, resized, type Hysteresis } from './rules.ts';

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
		onslot: (section: PageNode, cell: Cell, quick?: 'text' | 'image') => void;
		onkey: (event: KeyboardEvent, node: PageNode) => boolean;
	} = $props();

	const COLS = 8;
	let width = $state(0);
	let compact = $state(0);
	$effect(() => {
		const id = section.id;
		if (compact) ed.compactGrids.set(id, true);
		return () => {
			ed.compactGrids.delete(id);
		};
	});
	let grid = $state<HTMLDivElement>();
	const arrangement = $derived(ed.gridArrangement(section));
	let wide = $derived(arrangement === 'wide');
	// GridBaseCard uses the theme's density, not a fixed gutter.
	const inset = $derived(
		wide ? 'var(--theme-card-margin-wide, 16px)' : 'var(--theme-card-margin, 12px)'
	);
	let unit = $derived(width / COLS);
	let cards = $derived(section.children ?? []);
	// Section renders in desktop placement order, even on a phone. Match its
	// repeating card details without reordering editable nodes or their focus.
	const positions = $derived.by(() => {
		const items = cards.flatMap((node) => leaves.get(node.id)?.item ?? []);
		return new Map(items.sort(sortItems).map((item, index) => [item.id, index + 1]));
	});
	let context = $derived({ kind: kindOf(section) });
	let cells = $derived(cards.map((node) => cellOf(node, arrangement)));
	const board = $derived(isBoard(section));
	let dragging = $state<string | null>(null);
	let views = $state<Record<string, Leaf>>({});
	export function isDragging() {
		return !!dragging;
	}

	const hit = (a: Cell, b: Cell) =>
		a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
	// An empty grid shows a few places of different sizes, so it reads as blocks to arrange.
	let starters = $derived.by(() => {
		if (ed.contentOnly || cards.length || dragging) return [];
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
	// Show card-sized guides, not the underlying placement units. Odd-height
	// cards can still end halfway through a guide, so scan each column separately.
	let step = $derived(wide ? 2 : 4);
	let cardRows = $derived(Math.max(0, ...cells.map((cell) => cell.y + cell.height)));
	// Keep room to extend the last grid, but don't insert a phantom row between sections.
	let trailingRow = $derived(
		!ed.contentOnly && (dragging || !touch) && cards.length && ed.content.at(-1)?.id === section.id
	);
	let rows = $derived(
		Math.max(cardRows + (trailingRow ? step : 0), ...starters.map((cell) => cell.y + cell.height))
	);
	/** Free places, one per `step` cells. */
	let free = $derived.by(() => {
		if (ed.contentOnly || !cards.length) return [];
		const list: Cell[] = [];
		for (let x = 0; x < COLS; x += step) {
			for (let y = 0; y + step <= rows;) {
				const cell = { x, y, width: step, height: step };
				const occupied = cells.find((other) => hit(other, cell));
				if (occupied) y = occupied.y + occupied.height;
				else {
					list.push(cell);
					y += step;
				}
			}
		}
		return list.sort((a, b) => a.y - b.y || a.x - b.x);
	});
	const box = (cell: Cell) =>
		`left:calc(${cell.x * unit}px + ${inset});top:calc(${cell.y * unit}px + ${inset});width:calc(${cell.width * unit}px - 2 * ${inset});height:calc(${cell.height * unit}px - 2 * ${inset})`;

	/** The card type's size limits (Blento's definition): what a resize and the presets allow. */
	const limitsOf = (node: PageNode) => {
		const type = ed.typeOf(node);
		return type ? CardDefinitionsByType[type.cardType] : undefined;
	};
	const phone = () => !wide;
	/** Window auto-scroll near the top and bottom edge while dragging, as the current editors do. */
	const EDGE = 100;
	const SPEED = 10;

	/**
	 * Moves or resizes a card with the pointer. A drag starts after a few pixels anywhere on the
	 * card, text included: only text being edited (the caret's field), inputs and the controls keep
	 * the pointer. A click without movement still selects, or puts the caret into a text. Where a
	 * dragged card lands follows the current editors (`rules.ts`): columns in pairs, a swap with a
	 * card of its size on its row, else above or below the card under it. The cards are reset to
	 * where they were at the start on every step, so neighbours aren't pushed further and further.
	 */
	function gesture(event: PointerEvent, node: PageNode, mode: 'move' | 'resize') {
		if (ed.contentOnly) return;
		if (event.button !== 0 || !event.isPrimary || !grid || dragging) return;
		const onHandle = !!(event.currentTarget as HTMLElement).dataset.handle;
		// A finger on the card itself scrolls the page; its handle moves it.
		if (touch && !onHandle) return;
		const target = event.target as HTMLElement;
		if (
			!onHandle &&
			target.closest(
				'[contenteditable=true], input, textarea, select, button:not([data-draggable])'
			)
		)
			return;
		if (onHandle) event.preventDefault();
		event.stopPropagation();
		const box = grid;
		const transfer = mode === 'move' ? trackTransfer(ed, node.id, box) : undefined;
		const originalRows = rows;
		const start = { x: event.clientX, y: event.clientY };
		const from = cellOf(node, arrangement);
		const resizable = ed.typeOf(node)?.size?.resizable !== false;
		const limits = limitsOf(node);
		const bounds = boundsOf(limits, phone());
		// Where every card was when the drag started, in both arrangements (one may mirror the other).
		const before = cards.map((card) => ({
			id: card.id,
			wide: cellOf(card, 'wide'),
			default: cellOf(card, 'default')
		}));
		const placed = before.map((card) => ({ id: card.id, cell: card[arrangement] }));
		const memory: Hysteresis = { target: null, placement: null };
		const scale = () => unit * ed.zoom;
		const offset = (x: number, y: number) => {
			const rect = box.getBoundingClientRect();
			return { x: (x - rect.left) / scale(), y: (y - rect.top) / scale() };
		};
		const grabbed = offset(start.x, start.y);
		let pointer = { ...start };
		let tx: ReturnType<typeof ed.core.transaction> | null = null;
		let last = '';
		let frame = 0;
		/** Every card back where it was when the drag started (only the cells that moved). */
		const restore = (run: ReturnType<typeof ed.core.transaction>) => {
			const now = ed.find(node.id)?.parent?.children ?? [];
			for (const arrangement of ['wide', 'default'] as const) {
				const cells = before
					.filter((card) => {
						const current = now.find((child) => child.id === card.id);
						return (
							current &&
							JSON.stringify(cellOf(current, arrangement)) !== JSON.stringify(card[arrangement])
						);
					})
					.map((card) => ({ node: card.id, cell: card[arrangement] }));
				if (cells.length) run.run('setCells', { page: ed.open, arrangement, cells });
			}
		};
		const place = () => {
			const at = offset(pointer.x, pointer.y);
			if (transfer?.update(pointer.x, pointer.y)) {
				tx?.cancel();
				tx = null;
				last = '';
				return;
			}
			if (mode === 'resize') {
				const next = resized(from, at.x - grabbed.x, at.y - grabbed.y, bounds, phone());
				const key = JSON.stringify(next);
				if (key === last) return;
				last = key;
				tx ??= ed.core.transaction();
				ed.setCell(node.id, next, tx);
				return;
			}
			const drop = dropOf(
				{ id: node.id, cell: from },
				{
					x: from.x + at.x - grabbed.x,
					y: Math.min(from.y + at.y - grabbed.y, transfer ? originalRows - from.height : Infinity)
				},
				placed,
				phone(),
				memory
			);
			const key = JSON.stringify(drop);
			if (key === last) return;
			last = key;
			tx ??= ed.core.transaction();
			restore(tx);
			// Through `setCell` both times, so the core pushes, compacts and mirrors as for any move.
			ed.setCell(node.id, { ...from, x: drop.x, y: drop.y }, tx);
			if (drop.swap) {
				const other = placed.find((card) => card.id === drop.swap)!.cell;
				ed.setCell(drop.swap, { ...other, x: from.x, y: from.y }, tx);
			}
		};
		const scroll = () => {
			frame = 0;
			if (!dragging) return;
			const height = window.innerHeight;
			const by =
				pointer.y < EDGE
					? -SPEED * (1 - pointer.y / EDGE)
					: pointer.y > height - EDGE
						? SPEED * (1 - (height - pointer.y) / EDGE)
						: 0;
			if (!by) return;
			window.scrollBy(0, by);
			place();
			frame = requestAnimationFrame(scroll);
		};
		const onMove = (move: PointerEvent) => {
			if (move.pointerId !== event.pointerId) return;
			pointer = { x: move.clientX, y: move.clientY };
			if (!dragging) {
				if (Math.hypot(move.clientX - start.x, move.clientY - start.y) < 5) return;
				if (mode === 'resize' && !resizable) return;
				dragging = node.id;
				document.getSelection()?.removeAllRanges();
			}
			move.preventDefault();
			place();
			if (!frame) frame = requestAnimationFrame(scroll);
		};
		const end = (cancelled: boolean) => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', up);
			window.removeEventListener('pointercancel', cancel);
			window.removeEventListener('scroll', follow);
			window.removeEventListener('keydown', escape, true);
			window.removeEventListener('blur', cancel);
			cancelAnimationFrame(frame);
			// Cancelled (the browser took the pointer): every card back, and no history entry.
			if (cancelled || transfer?.outside) tx?.cancel();
			else tx?.commit();
			transfer?.end(cancelled);
			// The click that ends a drag is not a selection, nor a caret in a text.
			if (dragging) {
				swallowClick();
				dragging = null;
			}
		};
		const up = (e: PointerEvent) => {
			if (e.pointerId === event.pointerId) end(false);
		};
		const cancel = (e: Event) => {
			if (!(e instanceof PointerEvent) || e.pointerId === event.pointerId) end(true);
		};
		const escape = (e: KeyboardEvent) => {
			if (dragging && holdsHistory(e)) return;
			if (e.key === 'Escape') {
				e.preventDefault();
				if (dragging) swallowRelease();
				end(true);
			}
		};
		window.addEventListener('keydown', escape, true);
		window.addEventListener('blur', cancel);
		// The page scrolled under a held card (a wheel, the auto-scroll): it follows.
		const follow = () => dragging && place();
		window.addEventListener('scroll', follow, { passive: true });
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', up);
		window.addEventListener('pointercancel', cancel);
	}
	function keys(event: KeyboardEvent, node: PageNode) {
		if (event.target !== event.currentTarget || event.isComposing || event.defaultPrevented) return;
		if (editText(node.id, event) || onkey(event, node)) return;
		const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
			event.key
		];
		if (!move || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		if (event.shiftKey && ed.typeOf(node)?.size?.resizable === false) return;
		const cell = cellOf(node, arrangement);
		const bounds = boundsOf(limitsOf(node), phone());
		ed.place(node, nudged(cell, move[0], move[1], event.shiftKey, bounds, phone()));
	}
	const handle =
		'absolute z-10 grid size-(--handle) place-items-center rounded-full border border-base-300 bg-base-50 text-base-950 touch-none dark:border-base-700 dark:bg-base-900 dark:text-base-50';
	// A finger needs more than the 32px that is drawn. Reach outwards only, so the
	// card's own controls under a corner keep their taps.
	const reach = $derived(
		touch
			? "before:absolute before:-top-2 before:bottom-0 before:place-self-stretch before:content-[''] "
			: ''
	);
	const slot =
		'absolute grid cursor-pointer place-items-center rounded-card border border-dashed border-base-300 text-base-500 hover:bg-accent-500/5 transition-colors outline-offset-2 outline-accent-600 hover:border-accent-600 hover:text-accent-700 focus-visible:outline-2 dark:border-base-600 dark:text-base-400 dark:outline-accent-400 dark:hover:border-accent-400 dark:hover:text-accent-300';

	export function editText(id: string, event?: KeyboardEvent) {
		return views[id]?.edit(event);
	}
</script>

{#if board}
	<p class="text-base-600 dark:text-base-400 pb-2 text-center text-xs" data-board-source>
		{wide
			? `The board opens on the first ${OPENING_ROWS} rows.`
			: 'The board uses the desktop layout.'}
		Photos and drawings can repeat. Text and links appear once. Open Preview to see the board.
	</p>
{/if}
<div
	bind:this={grid}
	data-transfer-grid
	bind:clientWidth={width}
	class="group/grid @container/grid relative"
	style:--handle="{32 / ed.zoom}px"
	style:height="{rows * unit}px"
>
	<!-- Follow GridBaseCard's 42rem container query, including user font-size preferences. -->
	<span
		aria-hidden="true"
		class="pointer-events-none absolute w-px @min-[42rem]/grid:w-0"
		bind:clientWidth={compact}
	></span>
	{#if width}
		{#each starters as cell, index (`${cell.x}-${cell.y}`)}
			{@const quick = index === 0 ? undefined : index === (wide ? 1 : 2) ? 'text' : 'image'}
			{@const label =
				quick === 'text' ? 'Write text' : quick === 'image' ? 'Add image' : 'Add content'}
			<button
				type="button"
				data-free
				class={[
					slot,
					'group/starter text-base-600 dark:text-base-300 hover:bg-accent-500/10! border-base-400/70 dark:border-base-600 bg-white/30 dark:bg-black/10'
				]}
				style={box(cell)}
				onclick={(event) => {
					event.stopPropagation();
					onslot(section, cell, quick);
				}}
			>
				<span
					class={[
						'flex flex-col items-center font-medium',
						wide && width < 512
							? 'gap-1 text-[.6875rem] [&_svg]:size-4 [&>span]:size-8'
							: 'gap-2 text-[.8125rem]'
					]}
				>
					<span
						class="text-base-700 group-hover/starter:text-accent-600 dark:bg-base-800 dark:text-base-200 dark:group-hover/starter:text-accent-300 grid size-10 place-items-center rounded-full bg-white shadow-sm motion-safe:transition-transform motion-safe:group-hover/starter:scale-110"
					>
						<Icon img={quick === 'text' ? Type : quick === 'image' ? Image : Plus} size={20} />
					</span>{label}
				</span>
			</button>
		{/each}
		{#each free as cell, index (`${cell.x}-${cell.y}`)}
			<button
				type="button"
				data-free
				tabindex={index === 0 ? 0 : -1}
				aria-label="Add here"
				class={[
					slot,
					dragging
						? 'pointer-events-none opacity-50'
						: touch
							? 'opacity-40'
							: 'opacity-0 transition-opacity group-hover/grid:opacity-50 hover:opacity-100! focus-visible:opacity-100 motion-reduce:transition-none'
				]}
				style={box(cell)}
				onclick={(event) => {
					event.stopPropagation();
					onslot(section, { ...cell, width: 1, height: 1 });
				}}
			>
				{#if !dragging}<Icon img={Plus} size={16 / ed.zoom} />{/if}
			</button>
		{/each}
	{/if}
	{#if !ed.contentOnly && board && wide && cardRows > OPENING_ROWS}
		<div
			class="border-accent-500 pointer-events-none absolute inset-x-0 z-[1] border-t border-dashed"
			style:top="{OPENING_ROWS * unit}px"
		>
			<span
				class="bg-base-50 text-base-700 dark:bg-base-900 dark:text-base-200 absolute right-0 -translate-y-1/2 rounded-full px-2 text-xs"
			>
				Only around the opening
			</span>
		</div>
	{/if}
	{#each cards as node (node.id)}
		{@const selected = ed.selected === node.id}
		{@const controls = controlsFor(ed.typeOf(node), true, touch && !ed.contentOnly)}
		{@const leaf = leaves.get(node.id) ?? null}
		{@const position = positions.get(node.id)}
		<div
			data-node={node.id}
			data-grid-even={(position && position % 2 === 0) || undefined}
			data-grid-third={(position && position % 3 === 0) || undefined}
			data-sticker-card={node.id}
			role="button"
			tabindex="0"
			aria-pressed={selected}
			aria-label={ed.nameOf(node)}
			class={[
				'group/card rounded-card outline-accent-600 dark:outline-accent-400 absolute outline-offset-2 select-none focus-visible:outline-2',
				// Above the section's width grips, which would otherwise take a tap on its controls.
				selected && 'z-[11] outline-2',
				dragging === node.id
					? 'z-20 cursor-grabbing shadow-2xl motion-safe:scale-[1.03]'
					: 'transition-[scale,box-shadow,outline-color] duration-150 motion-reduce:transition-none',
				!touch && 'hover:outline-accent-500/60 hover:outline-2',
				!touch && !ed.contentOnly && 'cursor-grab'
			]}
			style={box(cellOf(node, arrangement))}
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
						<Leaf bind:this={views[node.id]} {ed} {node} {leaf} section={context} />
					</BaseCard>
				{:else}
					<Leaf bind:this={views[node.id]} {ed} {node} {leaf} section={context} />
				{/if}
			</div>
			{#if selected && !ed.contentOnly}
				<button
					type="button"
					data-remove
					aria-label="Delete {ed.nameOf(node)}"
					class={[
						handle,
						'-top-3 -left-3 cursor-pointer hover:text-red-500',
						reach && [reach, 'before:right-0 before:-left-2']
					]}
					onpointerdown={(event) => event.stopPropagation()}
					onclick={(event) => {
						event.stopPropagation();
						ed.remove(node.id);
					}}
				>
					<Icon img={X} size={16 / ed.zoom} />
				</button>
			{/if}
			{#if selected && !ed.contentOnly && controls.text}
				<TextScale {ed} {node} preview={(size) => views[node.id]?.previewSize(size)} />
			{/if}
			{#if selected && (ed.cardFeed(node) || (controls.settings && !controls.image))}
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
					onpointerdown={(event) => event.stopPropagation()}
					onclick={(event) => {
						event.stopPropagation();
						ed.settingsOpen = !ed.settingsOpen;
					}}
				>
					<Icon img={Ellipsis} size={15 / ed.zoom} />
				</button>
			{/if}
			{#if touch}
				{#if selected && !ed.contentOnly}
					<span
						data-handle="move"
						aria-hidden="true"
						class={[handle, reach, '-top-3 left-1/2 -translate-x-1/2 before:-inset-x-2']}
						onpointerdown={(event) => gesture(event, node, 'move')}
					>
						<Icon img={Move} size={15 / ed.zoom} />
					</span>
				{/if}
			{/if}
			{#if (!touch || (selected && controls.image)) && !ed.contentOnly && ed.typeOf(node)?.size?.resizable !== false}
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
