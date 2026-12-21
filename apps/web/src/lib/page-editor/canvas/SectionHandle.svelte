<script lang="ts">
	import { tick } from 'svelte';
	import { Icon, Menu, MenuItem, MenuSeparator } from '@atmo-dev/kit';
	import {
		ArrowLeftRight,
		ArrowUpDown,
		ArrowUp,
		ArrowDown,
		Copy,
		Ellipsis,
		Eye,
		PenLine,
		Plus,
		Move,
		Trash2
	} from '@sketchyicons/svelte';
	import { readFeed, feedTitle } from '#lib/page/feed.ts';
	import { sections } from '#lib/page/sections.ts';
	import { kindOf } from '../document.ts';
	import SectionWidth from './SectionWidth.svelte';
	import { sectionLook } from '#lib/page/section-look.ts';
	import { blockOptions } from '#lib/page/blocks.ts';
	import SectionSurface from '../ui/SectionSurface.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		section,
		current,
		touch,
		hidden,
		stacked,
		insert
	}: {
		ed: EditorState;
		section: PageNode;
		current: boolean;
		touch: boolean;
		hidden: boolean;
		stacked?: boolean;
		insert: (before?: boolean) => void;
	} = $props();
	const name = $derived(ed.sectionName(section));
	// A selected item inside has controls of its own in the same corner.
	const inner = $derived(
		!!ed.selected && ed.selected !== section.id && ed.find(ed.selected)?.parent?.id === section.id
	);
	const look = $derived(sectionLook(section));
	const kind = $derived(kindOf(section));
	// Use the layout's public name, not a custom heading or an internal preset key.
	const labels: Partial<Record<typeof kind, string>> = {
		grid: 'grid',
		links: 'list',
		buttons: 'badges',
		guestbook: 'guestbook wall',
		card: 'section',
		other: 'section',
		now: 'section'
	};
	const feed = $derived(readFeed(section));
	const label = $derived(
		feed ? feedTitle(feed) : (labels[kind] ?? sections[kind].name.toLowerCase())
	);
	const index = $derived(ed.content.indexOf(section));
	let menuOpen = $state(false);
	let editButton = $state<HTMLButtonElement>();
	let moved = false;
	function reorder(by: number) {
		ed.moveSection(section, by);
		void tick().then(() => editButton?.focus({ preventScroll: true }));
	}
	function swap() {
		const options = blockOptions(section);
		ed.setBlock(
			section,
			stacked
				? { order: options.order === 'text' ? 'photo' : 'text' }
				: { side: options.side === 'right' ? 'left' : 'right' }
		);
	}
	let paper = $state(false);
	let anchor = $state<HTMLElement>();
	function showPaper(target: HTMLElement) {
		ed.select(null);
		ed.currentId = section.id;
		anchor = target;
		paper = true;
	}
	// Leave normal clicks to section selection and card context menus to the card.
	function paperMenu(point: HTMLElement) {
		const root = point.closest('section')!;
		function menu(event: MouseEvent) {
			if (
				event.defaultPrevented ||
				!(event.target instanceof HTMLElement) ||
				window.getSelection()?.toString()
			)
				return;
			if (
				event.target !== root &&
				!event.target.matches(
					'[data-list-rows], .story-feature:not(.photo), .story-feature:not(.photo) > .copy, .stories'
				)
			)
				return;
			event.preventDefault();
			event.stopPropagation();
			const box = root.getBoundingClientRect();
			point.style.left = `${((event.clientX - box.left) * 100) / box.width}%`;
			point.style.top = `${((event.clientY - box.top) * 100) / box.height}%`;
			showPaper(point);
		}
		root.addEventListener('contextmenu', menu);
		return { destroy: () => root.removeEventListener('contextmenu', menu) };
	}
	let drag = $state<{
		pointer: number;
		from: number;
		start: number;
		to: number;
		y?: number;
		left: number;
		width: number;
	}>();
	function start(event: PointerEvent) {
		moved = false;
		if (event.button !== 0 || !event.isPrimary || ed.content.length < 2) return;
		const button = event.currentTarget as HTMLButtonElement;
		const rect = button.closest('section')!.getBoundingClientRect();
		const from = ed.content.indexOf(section);
		drag = {
			pointer: event.pointerId,
			from,
			to: from,
			start: event.clientY,
			left: rect.left,
			width: rect.width
		};
		button.setPointerCapture(event.pointerId);
		ed.currentId = section.id;
	}
	function move(event: PointerEvent) {
		if (
			!drag ||
			drag.pointer !== event.pointerId ||
			(Math.abs(drag.start - event.clientY) < 4 && drag.y === undefined)
		)
			return;
		moved = true;
		const rows = [
			...document.querySelectorAll<HTMLElement>('[data-atmo-site="editor"] [data-section]')
		].map((e) => e.getBoundingClientRect());
		if (rows.length !== ed.content.length) return;
		const to = rows.filter(
			(box, i) => i !== drag!.from && event.clientY > box.top + box.height / 2
		).length;
		drag.to = to;
		drag.y = (to > drag.from ? rows[to].bottom : rows[to].top) - 2;
		if (event.clientY < 90) window.scrollBy(0, -16);
		else if (event.clientY > window.innerHeight - 48) window.scrollBy(0, 16);
	}
	$effect(() => {
		if (!drag) return;
		function escape(event: KeyboardEvent) {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			event.stopPropagation();
			moved = true;
			drag = undefined;
		}
		window.addEventListener('keydown', escape, true);
		return () => window.removeEventListener('keydown', escape, true);
	});
	function end(event: PointerEvent) {
		if (!drag || drag.pointer !== event.pointerId) return;
		if (drag.to !== drag.from && ed.content.indexOf(section) === drag.from)
			ed.moveSection(section, drag.to - drag.from);
		drag = undefined;
	}
</script>

<span class="pointer-events-none absolute size-px" use:paperMenu></span>
{#if anchor}
	<Sheet
		bind:open={paper}
		{anchor}
		title="{name} background"
		side="right"
		align="start"
		onCloseAutoFocus={(event) => {
			event.preventDefault();
			editButton?.focus({ preventScroll: true });
		}}
	>
		<div class="grid gap-3 text-[.8125rem]">
			<SectionSurface {ed} {section} {look} />
		</div>
	</Sheet>
{/if}
{#if !touch || current}
	<SectionWidth
		{name}
		width={look.width}
		narrow={section.style?.width === 'narrow'}
		visible={current && !inner}
		commit={(width) => ed.setSectionLook(section, { width })}
	/>
{/if}
<div
	data-section-handle
	class="handle border-base-300 bg-base-50 text-base-700 dark:border-base-700 dark:bg-base-900 dark:text-base-200 absolute z-10 flex items-center rounded-full border shadow-sm motion-safe:transition-opacity"
	class:active={(current && !inner) || hidden || paper || !!drag || menuOpen}
	class:pinned={paper || !!drag || menuOpen || (ed.settingsOpen && ed.selected === section.id)}
	class:compact={touch && (!current || inner)}
	class:canvas={kind === 'canvas'}
	class:bleed={kind === 'card' && blockOptions(section).frame === 'bleed'}
>
	<button
		bind:this={editButton}
		type="button"
		class="min-w-0! gap-1.5 px-2.5 text-xs font-medium"
		class:movable={ed.content.length > 1}
		data-settings={section.id}
		data-layout-button={feed ? '' : undefined}
		aria-label="Edit {label}"
		aria-haspopup="dialog"
		aria-expanded={ed.settingsOpen && ed.selected === section.id}
		title={ed.content.length > 1 ? `Edit ${label} · Drag or use ↑ and ↓ to move` : `Edit ${label}`}
		onpointerdown={start}
		onpointermove={move}
		onpointerup={end}
		onlostpointercapture={() => (drag = undefined)}
		onkeydown={(e) => {
			if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
				e.preventDefault();
				e.stopPropagation();
				reorder(e.key === 'ArrowUp' ? -1 : 1);
			}
		}}
		onclick={(event) => {
			event.stopPropagation();
			if (event.detail && moved) return;
			ed.select(section.id, true);
		}}
	>
		<Icon img={PenLine} size={14} class="shrink-0" />
		<span class="truncate">Edit {label}</span>
	</button>
	<Menu
		label="Section actions"
		align="start"
		class="max-h-[70dvh] overflow-y-auto"
		bind:open={menuOpen}
	>
		{#snippet trigger({ props })}
			<button
				{...props}
				type="button"
				aria-label="More actions for {name}"
				title="More section actions"
			>
				<Icon img={Ellipsis} size={16} />
			</button>
		{/snippet}
		{#if hidden}
			<MenuItem icon={Eye} onselect={() => ed.setSectionLook(section, { hidden: undefined })}>
				Show on site
			</MenuItem>
		{/if}
		{#if kind === 'split'}
			<MenuItem icon={stacked ? ArrowUpDown : ArrowLeftRight} onselect={swap}>
				{stacked
					? ed.arrangement === 'default'
						? 'Swap phone order'
						: 'Swap stack order'
					: 'Swap sides'}
			</MenuItem>
		{/if}
		<MenuItem
			icon={Copy}
			onselect={() => {
				ed.transferSection(section);
			}}
		>
			Duplicate section
		</MenuItem>
		{#if index > 0}<MenuItem icon={ArrowUp} onselect={() => reorder(-1)}>Move up</MenuItem>{/if}
		{#if index < ed.content.length - 1}<MenuItem icon={ArrowDown} onselect={() => reorder(1)}>
				Move down
			</MenuItem>{/if}
		{#each ed.pages.filter((page) => page.rkey !== ed.open) as page (page.rkey)}
			<MenuItem
				icon={Move}
				onselect={() => {
					ed.transferSection(section, page);
				}}
			>
				Move to {ed.pageTitle(page)}
			</MenuItem>
		{/each}
		<MenuSeparator />
		<MenuItem icon={Trash2} destructive onselect={() => ed.remove(section.id)}>
			Delete section
		</MenuItem>
	</Menu>
</div>
<!-- Where this section meets the next one. Hovering that seam, focusing it or, on touch,
     the current section shows a plus. It takes no room of its own. -->
{#each ed.content[0] === section ? [true, false] : [false] as before (before)}
	<button
		type="button"
		data-seam={before ? 'before' : 'after'}
		class={[
			'seam absolute inset-x-0 z-20 cursor-pointer',
			before ? 'top-0' : 'top-full',
			current && touch && !inner && 'shown'
		]}
		aria-label={`New section ${before ? 'before' : 'after'} ${name}`}
		title="Add a section here"
		onclick={(e) => {
			e.stopPropagation();
			ed.select(null);
			ed.currentId = section.id;
			insert(before);
		}}
	>
		<span
			class="bg-accent-500 dark:bg-accent-400 pointer-events-none absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full"
		></span>
		<span
			class="bg-accent-500 dark:bg-accent-400 pointer-events-none absolute top-1/2 left-1/2 grid size-7 -translate-1/2 place-items-center rounded-full text-white shadow-sm dark:text-black"
		>
			<Icon img={Plus} size={16} />
		</span>
	</button>
{/each}
{#if drag?.y !== undefined && drag.to !== drag.from}
	<div
		class="bg-accent-500 pointer-events-none fixed z-50 h-1 rounded-full shadow-sm"
		style:top="{drag.y}px"
		style:left="{drag.left}px"
		style:width="{drag.width}px"
	></div>
{/if}

<style>
	.handle {
		top: -0.5rem;
		left: 0.75rem;
		height: 1.875rem;
		max-width: calc(100% - 1.5rem);
		scroll-margin-top: 5rem;
	}
	/* Only the section's own padding reveals its tools. The handle is itself a
	   continuous hover target so the pointer can travel from the edge to either action. */
	:global(section[data-section]:not(:hover)) .handle:not(.active, .compact, :hover, :focus-within),
	:global(section[data-section]:has(> :hover:not([data-section-handle])))
		.handle:not(.active, .compact, :hover, :focus-within) {
		opacity: 0;
	}
	:global(
			section[data-section]:has(
					:is(
						[data-node],
						[contenteditable],
						[data-photo],
						[data-project],
						[data-press],
						.media,
						.story-action,
						input,
						textarea
					):hover
				)
		)
		.handle:not(.pinned, .compact, :hover, :focus-within) {
		opacity: 0;
	}
	.handle.canvas {
		top: 0.375rem;
	}
	/* A full-bleed card has no top inset. Reserve the pill's height in the editor
	   and clear the child delete handle, even while the child is selected. */
	.handle.bleed {
		position: relative;
		width: fit-content;
		left: 1.75rem;
	}
	.handle .movable {
		cursor: grab;
		touch-action: none;
	}
	.handle .movable:active {
		cursor: grabbing;
	}
	.handle button,
	.seam {
		scroll-margin-top: 5rem;
	}
	.handle button {
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		min-width: 2rem;
		height: 100%;
		border-radius: 999px;
	}
	.handle button:hover {
		background: color-mix(in srgb, currentColor 9%, transparent);
	}
	.handle button:focus-visible {
		outline: 2px solid var(--color-accent-500);
	}
	@media (pointer: coarse), (width < 48rem) {
		.handle {
			top: -0.875rem;
			height: 2.25rem;
			max-width: calc(100% - 4.25rem);
		}
		.handle button {
			min-width: 2.25rem;
		}
		/* The menu opens on pointerdown. Expanding the label here would move the
		   overflow trigger out from under the finger before the click arrives. */
		.handle.compact span {
			display: none;
		}
	}
	/* Centred on the seam, half over each section. Hidden until hovered or focused. */
	.seam {
		height: 1rem;
		left: 35%;
		right: 35%;
		translate: 0 -50%;
		opacity: 0;
	}
	.seam:is(:hover, :focus-visible, .shown) {
		opacity: 1;
	}
	.seam:focus-visible {
		outline: none;
	}
	.seam:focus-visible > span:last-child {
		outline: 2px solid var(--color-accent-500);
		outline-offset: 2px;
	}
	@media (pointer: coarse), (width < 48rem) {
		.seam:not(.shown) {
			pointer-events: none;
		}
		/* Only the plus itself takes taps, leaving the section's own controls beside it free. */
		.seam {
			height: 2.75rem;
			left: calc(50% - 1.375rem);
			right: auto;
			width: 2.75rem;
		}
		.seam[data-seam='before'] {
			left: auto;
			right: 0.25rem;
			top: 0.625rem;
			height: 1.75rem;
		}
		.seam > span:first-child {
			display: none;
		}
	}
</style>
