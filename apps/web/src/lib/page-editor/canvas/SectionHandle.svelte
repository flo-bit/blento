<script lang="ts">
	import { tick } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import {
		ArrowLeftRight,
		ArrowUpDown,
		EyeOff,
		GripVertical,
		Palette,
		Plus,
		SlidersHorizontal,
		X
	} from '@sketchyicons/svelte';
	import { blockSettings } from '#lib/page-blocks/editor.ts';
	import { kindOf } from '../document.ts';
	import SectionWidth from './SectionWidth.svelte';
	import { sectionLook, withSectionLook, type SectionLook } from '#lib/page/section-look.ts';
	import { blockOptions, patchBlock } from '#lib/page/blocks.ts';
	import SectionSurface from '../ui/SectionSurface.svelte';
	import SectionSurfaceGap from '../ui/SectionSurfaceGap.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import SectionGap from './SectionGap.svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		section,
		current,
		touch,
		hidden,
		stacked,
		addContent,
		insert
	}: {
		ed: EditorState;
		section: PageNode;
		current: boolean;
		touch: boolean;
		hidden: boolean;
		stacked?: boolean;
		addContent?: () => void;
		insert: () => void;
	} = $props();
	const name = $derived(ed.sectionName(section));
	const look = $derived(sectionLook(section));
	const hasGap = $derived(ed.content[0]?.id !== section.id);
	const kind = $derived(kindOf(section));
	const settings = $derived(
		(kind === 'list' && addContent) ||
			(!!blockSettings(kind) && kind !== 'buttons' && kind !== 'webring')
	);
	let paper = $state(false);
	let gapOnly = $state(false);
	let anchor = $state<HTMLElement>();
	function change(patch: SectionLook) {
		// A Hero's own fill normally covers the entire frame. Painting it directly replaces
		// that fill in the same history entry. Leave photos and inset Split panels untouched.
		if (
			('surface' in patch || patch.texture) &&
			anchor?.closest('section')?.querySelector('.story-feature.hero:is(.gradient,.accent)')
		) {
			ed.replaceBlock(withSectionLook(patchBlock(section, { tone: 'clear' }), patch));
		} else ed.setSectionLook(section, patch);
	}
	function showPaper(target: HTMLElement, gap = false) {
		gapOnly = gap;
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
					'[data-list-rows], .story-feature:is(.clear, .hero:not(.photo)), .story-feature:is(.clear, .hero:not(.photo)) > .copy, .stories'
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
		if (event.button !== 0 || !event.isPrimary) return;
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
		const rows = [
			...document.querySelectorAll<HTMLElement>('[data-atmo-site="editor"] [data-section]')
		].map((e) => e.getBoundingClientRect());
		if (rows.length !== ed.content.length) return;
		const to = rows.filter(
			(box, i) => i !== drag!.from && event.clientY > box.top + box.height / 2
		).length;
		drag.to = to;
		drag.y = to > drag.from ? rows[to].bottom + 12 : rows[to].top - 12;
		if (event.clientY < 90) window.scrollBy(0, -16);
		else if (event.clientY > window.innerHeight - 48) window.scrollBy(0, 16);
	}
	$effect(() => {
		if (!drag) return;
		function escape(event: KeyboardEvent) {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			event.stopPropagation();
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
{#if hasGap}
	<SectionGap
		{name}
		gap={look.gapBefore}
		{touch}
		visible={current || paper}
		commit={(gapBefore) => change({ gapBefore })}
		open={(button) => showPaper(button, true)}
	/>
{/if}
{#if anchor}
	<Sheet
		bind:open={paper}
		{anchor}
		title={gapOnly ? `Gap above ${name}` : `${name} background`}
		side="right"
		align="start"
		onCloseAutoFocus={(event) => {
			event.preventDefault();
			const trigger =
				anchor instanceof HTMLButtonElement
					? anchor
					: anchor?.closest('section')?.querySelector<HTMLButtonElement>('[data-paper]');
			trigger?.focus({ preventScroll: true });
		}}
	>
		<div class="grid gap-3 text-[.8125rem]">
			{#if gapOnly}
				<SectionSurfaceGap {look} {change} />
			{:else}
				<SectionSurface {ed} {section} {look} {change} />
			{/if}
		</div>
	</Sheet>
{/if}
<SectionWidth
	{name}
	width={look.width}
	narrow={section.style?.width === 'narrow'}
	visible={current || touch}
	commit={(width) => change({ width })}
/>
<button
	type="button"
	aria-label="Delete {name} section"
	title="Delete section"
	class={[
		'remove bg-base-50 dark:bg-base-900 border-base-300 dark:border-base-700 text-base-700 dark:text-base-200 absolute z-10 grid size-7 cursor-pointer place-items-center rounded-full border shadow-sm hover:text-red-500',
		!current &&
			!hidden &&
			!touch &&
			'opacity-0 group-focus-within/section:opacity-100 group-hover/section:opacity-100'
	]}
	onclick={(event) => {
		event.stopPropagation();
		ed.remove(section.id);
	}}
>
	<Icon img={X} size={16} />
</button>
<div
	data-section-handle
	class:with-gap={hasGap}
	class={[
		'handle border-base-300 bg-base-50 text-base-700 dark:border-base-700 dark:bg-base-900 dark:text-base-200 absolute -top-[31px] left-0 z-10 flex h-7 max-w-[calc(100%-2rem)] items-center rounded-full border shadow-sm motion-safe:transition-opacity',
		!current &&
			!touch &&
			!hidden &&
			!paper &&
			!drag &&
			'opacity-0 group-focus-within/section:opacity-100 group-hover/section:opacity-100'
	]}
>
	{#if ed.content.length > 1}
		<button
			type="button"
			class="cursor-grab! touch-none active:cursor-grabbing!"
			aria-label="Move {name} section"
			title="Drag or use ↑ and ↓"
			onpointerdown={start}
			onpointermove={move}
			onpointerup={end}
			onlostpointercapture={() => (drag = undefined)}
			onkeydown={(e) => {
				if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
					e.preventDefault();
					e.stopPropagation();
					const button = e.currentTarget;
					ed.moveSection(section, e.key === 'ArrowUp' ? -1 : 1);
					void tick().then(() => button.focus({ preventScroll: true }));
				}
			}}
			onclick={(e) => e.stopPropagation()}
		>
			<Icon img={GripVertical} size={15} />
		</button>
	{/if}
	{#if hidden}
		<button
			type="button"
			title="Show on site"
			aria-label="Show {name} on site"
			onclick={(event) => {
				event.stopPropagation();
				change({ hidden: undefined });
			}}
		>
			<Icon img={EyeOff} size={15} />
		</button>
	{/if}
	{#if settings}
		<button
			type="button"
			title="{name} settings"
			class="min-w-0! gap-1.5 px-2 text-xs font-medium"
			data-settings={section.id}
			aria-label="{name}, section settings"
			onclick={(event) => {
				event.stopPropagation();
				if (kind === 'list') addContent?.();
				else ed.select(section.id, true);
			}}
		>
			<span class="truncate">{name}</span><Icon
				img={SlidersHorizontal}
				size={14}
				class="shrink-0"
			/>
		</button>
	{:else}
		<span class="truncate px-2 text-xs font-medium">{name}</span>
	{/if}
	<button
		type="button"
		data-paper
		aria-label="Style {name} background"
		title="Background"
		onclick={(event) => {
			event.stopPropagation();
			showPaper(event.currentTarget);
		}}
	>
		<Icon img={Palette} size={15} />
	</button>
	{#if kind === 'split'}
		{@const label = stacked
			? ed.arrangement === 'default'
				? 'Swap phone order'
				: 'Swap stack order'
			: 'Swap sides'}
		<button
			type="button"
			title={label}
			aria-label={label}
			onclick={(event) => {
				event.stopPropagation();
				const options = blockOptions(section);
				ed.setBlock(
					section,
					stacked
						? { order: options.order === 'text' ? 'photo' : 'text' }
						: { side: options.side === 'right' ? 'left' : 'right' }
				);
			}}
		>
			<Icon img={stacked ? ArrowUpDown : ArrowLeftRight} size={16} />
		</button>
	{:else if addContent && kind !== 'list'}
		<button
			type="button"
			title="Add to {name}"
			aria-label="Add to {name}"
			onclick={(e) => {
				e.stopPropagation();
				ed.select(null);
				ed.slot = null;
				ed.currentId = section.id;
				addContent?.();
			}}
		>
			<Icon img={Plus} size={16} />
		</button>
	{/if}
</div>
<button
	type="button"
	class={[
		'bg-base-50 dark:bg-base-900 border-base-300 dark:border-base-700 text-base-700 dark:text-base-200 hover:bg-base-100 dark:hover:bg-base-800 absolute top-full left-1/2 z-10 mt-1 flex -translate-x-1/2 cursor-pointer items-center gap-1 rounded-full border px-3 text-xs font-medium whitespace-nowrap shadow-sm',
		touch ? 'h-9' : 'h-7',
		!current &&
			!touch &&
			'opacity-0 group-focus-within/section:opacity-100 group-hover/section:opacity-100'
	]}
	aria-label="New section after {name}"
	onclick={(e) => {
		e.stopPropagation();
		ed.select(null);
		ed.currentId = section.id;
		insert();
	}}
>
	<Icon img={Plus} size={15} /> New section
</button>
{#if drag?.y !== undefined && drag.to !== drag.from}
	<div
		class="bg-accent-500 pointer-events-none fixed z-50 h-1 rounded-full shadow-sm"
		style:top="{drag.y}px"
		style:left="{drag.left}px"
		style:width="{drag.width}px"
	></div>
{/if}

<style>
	/* Bridge the small gap above the outline so the handle stays visible while crossing it. */
	.handle::after {
		content: '';
		position: absolute;
		inset: 100% 0 -6px;
	}
	.handle.with-gap {
		max-width: calc(100% - 6.5rem);
	}
	.remove {
		top: -31px;
		right: -10px;
	}
	.handle button {
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		min-width: 1.9rem;
		height: 100%;
		border-radius: 999px;
	}
	.handle button:hover {
		background: color-mix(in srgb, currentColor 9%, transparent);
	}
	@media (pointer: coarse) {
		.remove {
			width: 2.125rem;
			height: 2.125rem;
			top: -2.45rem;
		}
		.handle {
			height: 2.125rem;
			top: -2.45rem;
		}
		.handle button {
			min-width: 2rem;
		}
	}
</style>
