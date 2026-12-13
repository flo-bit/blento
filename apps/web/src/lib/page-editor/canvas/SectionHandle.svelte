<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { Ellipsis, EyeOff, GripVertical, Palette, Plus } from '@sketchyicons/svelte';
	import { sectionLook, withSectionLook, type SectionLook } from '#lib/page/section-look.ts';
	import { patchBlock } from '#lib/page/blocks.ts';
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
		addContent,
		insert
	}: {
		ed: EditorState;
		section: PageNode;
		current: boolean;
		touch: boolean;
		hidden: boolean;
		addContent?: () => void;
		insert: () => void;
	} = $props();
	const name = $derived(ed.sectionName(section));
	const look = $derived(sectionLook(section));
	const hasGap = $derived(ed.content[0]?.id !== section.id);
	let paper = $state(false);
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
	function showPaper(target: HTMLElement) {
		ed.select(null);
		ed.currentId = section.id;
		anchor = target;
		paper = true;
	}
	// Only bare paper is clickable. Never intercept a field, link, crop or layout gesture.
	function paperClick(point: HTMLElement) {
		const root = point.closest('section')!;
		// Releasing pointer capture on Escape can send a click to the common
		// ancestor of the drag handle and the release point, e.g. Split paper.
		let pressed: EventTarget | null = null;
		function down(event: PointerEvent) {
			pressed = event.target;
		}
		function click(event: MouseEvent) {
			const start = pressed;
			pressed = null;
			if (
				event.defaultPrevented ||
				event.button !== 0 ||
				start !== event.target ||
				!(event.target instanceof HTMLElement)
			)
				return;
			if (
				event.target !== root &&
				!event.target.matches(
					'.story-feature:is(.clear, .hero:not(.photo)), .story-feature:is(.clear, .hero:not(.photo)) > .copy, .stories'
				)
			)
				return;
			event.stopPropagation();
			const box = root.getBoundingClientRect();
			point.style.left = `${((event.clientX - box.left) * 100) / box.width}%`;
			point.style.top = `${((event.clientY - box.top) * 100) / box.height}%`;
			showPaper(point);
		}
		root.addEventListener('pointerdown', down, true);
		root.addEventListener('click', click);
		return {
			destroy() {
				root.removeEventListener('pointerdown', down, true);
				root.removeEventListener('click', click);
			}
		};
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
	function end(event: PointerEvent) {
		if (!drag || drag.pointer !== event.pointerId) return;
		if (drag.to !== drag.from && ed.content.indexOf(section) === drag.from)
			ed.moveSection(section, drag.to - drag.from);
		drag = undefined;
	}
</script>

<span class="pointer-events-none absolute size-px" use:paperClick></span>
{#if hasGap}
	<SectionGap
		{name}
		gap={look.gapBefore}
		{touch}
		visible={current || paper}
		commit={(gapBefore) => change({ gapBefore })}
		open={showPaper}
	/>
{/if}
{#if anchor}
	<Sheet
		bind:open={paper}
		{anchor}
		title="{name} appearance"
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
			{#if hasGap}<SectionSurfaceGap {look} {change} />{/if}
			<SectionSurface {ed} {section} {look} {change} samples />
		</div>
	</Sheet>
{/if}
<div
	data-section-handle
	class:with-gap={hasGap}
	class={[
		'handle border-base-300 bg-base-50 text-base-700 dark:border-base-700 dark:bg-base-900 dark:text-base-200 absolute -top-[31px] left-3 z-10 flex h-7 max-w-[calc(100%-1.5rem)] items-center rounded-full border shadow-sm motion-safe:transition-opacity',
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
					ed.moveSection(section, e.key === 'ArrowUp' ? -1 : 1);
				}
			}}
			onclick={(e) => e.stopPropagation()}
		>
			<Icon img={GripVertical} size={15} />
		</button>
	{/if}
	<button
		type="button"
		class="min-w-0! gap-1.5 px-2.5 text-xs font-medium"
		data-settings={section.id}
		aria-label="{name}, section settings"
		onclick={(e) => {
			e.stopPropagation();
			ed.select(section.id, true);
		}}
	>
		{#if hidden}<Icon img={EyeOff} size={14} />{/if}<span class="truncate">{name}</span><Icon
			img={Ellipsis}
			size={15}
			class="shrink-0"
		/>
	</button>
	<button
		type="button"
		data-paper
		aria-label="Style {name} background"
		title="Background and text spacing"
		onclick={(event) => {
			event.stopPropagation();
			showPaper(event.currentTarget);
		}}
	>
		<Icon img={Palette} size={15} />
	</button>
	{#if addContent}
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
		'bg-base-50 dark:bg-base-900 border-base-300 dark:border-base-700 text-base-700 dark:text-base-200 hover:bg-base-100 dark:hover:bg-base-800 absolute top-full left-1/2 z-10 mt-1 grid size-7 -translate-x-1/2 cursor-pointer place-items-center rounded-full border shadow-sm',
		touch && 'size-9',
		!current &&
			!touch &&
			'opacity-0 group-focus-within/section:opacity-100 group-hover/section:opacity-100'
	]}
	aria-label="Insert after {name}"
	title="Insert section below"
	onclick={(e) => {
		e.stopPropagation();
		ed.select(null);
		ed.currentId = section.id;
		insert();
	}}
>
	<Icon img={Plus} size={15} />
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
		.handle {
			height: 2.125rem;
			top: -2.45rem;
		}
		.handle button {
			min-width: 2.125rem;
		}
	}
</style>
