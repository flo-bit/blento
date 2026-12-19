<script lang="ts">
	import { tick } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import {
		ArrowLeftRight,
		ArrowUpDown,
		EyeOff,
		GripVertical,
		Palette,
		PenLine,
		Plus,
		SlidersHorizontal,
		Trash2
	} from '@sketchyicons/svelte';
	import { isConnected } from '../integrations.ts';
	import SourceControls from '../ui/SourceControls.svelte';
	import { kindOf } from '../document.ts';
	import SectionWidth from './SectionWidth.svelte';
	import { sectionLook, withSectionLook, type SectionLook } from '#lib/page/section-look.ts';
	import { blockOptions, patchBlock } from '#lib/page/blocks.ts';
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
		insert: (before?: boolean) => void;
	} = $props();
	const name = $derived(ed.sectionName(section));
	// A selected item inside has controls of its own in the same corner.
	const inner = $derived(
		!!ed.selected && ed.selected !== section.id && ed.find(ed.selected)?.parent?.id === section.id
	);
	const look = $derived(sectionLook(section));
	const kind = $derived(kindOf(section));
	const settings = $derived(kind !== 'list' || !!addContent);
	let paper = $state(false);
	let anchor = $state<HTMLElement>();
	function change(patch: SectionLook) {
		// A Hero's own fill normally covers the entire frame. Painting it directly replaces
		// that fill in the same history entry. Leave Hero photos untouched.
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
			const trigger =
				anchor instanceof HTMLButtonElement
					? anchor
					: anchor?.closest('section')?.querySelector<HTMLButtonElement>('[data-paper]');
			trigger?.focus({ preventScroll: true });
		}}
	>
		<div class="grid gap-3 text-[.8125rem]">
			<SectionSurface {ed} {section} {look} {change} />
		</div>
	</Sheet>
{/if}
{#if !touch || current}
	<SectionWidth
		{name}
		width={look.width}
		narrow={section.style?.width === 'narrow'}
		visible={current || touch}
		commit={(width) => change({ width })}
	/>
{/if}
<div
	data-section-handle
	class={[
		'handle border-base-300 bg-base-50 text-base-700 dark:border-base-700 dark:bg-base-900 dark:text-base-200 absolute z-10 flex h-7 items-center rounded-full border shadow-sm motion-safe:transition-opacity',
		kind === 'canvas' && 'canvas-handle',
		!current &&
			kind !== 'canvas' &&
			!hidden &&
			!paper &&
			!drag &&
			!touch &&
			'opacity-0 group-focus-within/section:opacity-100 group-hover/section:opacity-100',
		kind !== 'canvas' && !paper && !drag && !hidden && !touch && 'contextual',
		touch && !current && !hidden && kind !== 'canvas' && 'quiet',
		inner &&
			kind !== 'gallery' &&
			kind !== 'canvas' &&
			!paper &&
			!drag &&
			'pointer-events-none opacity-0! focus-within:pointer-events-auto focus-within:opacity-100!'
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
	{#if isConnected(section)}
		<SourceControls {ed} {section} />
	{:else if settings}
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
			{#if kind === 'canvas'}
				<span class="truncate">{name}</span><Icon img={SlidersHorizontal} size={14} />
			{:else}
				<Icon img={PenLine} size={14} class="shrink-0" />
				<span class="truncate">{kind === 'list' ? 'Edit source' : 'Edit section'}</span>
			{/if}
		</button>
	{:else}
		<span class="truncate px-2 text-xs font-medium">{name}</span>
	{/if}
	{#if !touch || current}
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
	{/if}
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
	{:else if addContent && kind !== 'list' && !isConnected(section)}
		<button
			type="button"
			title={kind === 'gallery' ? 'Add photos' : `Add to ${name}`}
			aria-label={kind === 'gallery' ? 'Add photos' : `Add to ${name}`}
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
	{#if !touch || current}
		<button
			type="button"
			class="hover:text-red-500"
			aria-label="Delete {name} section"
			title="Delete section"
			onclick={(event) => {
				event.stopPropagation();
				ed.remove(section.id);
			}}
		>
			<Icon img={Trash2} size={15} />
		</button>
	{/if}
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
		top: -0.25rem;
		left: 0.75rem;
		max-width: calc(100% - 1rem);
		scroll-margin-top: 5rem;
	}
	/* The selected card or field has its own controls. Do not mask them with the section tools. */
	:global(
			section[data-section]:has(
					:is(
						[data-node],
						[data-project],
						[contenteditable],
						textarea,
						input,
						[data-press],
						[data-action='crop'],
						.story-action,
						.media,
						[data-photo]
					):hover
				)
		)
		.contextual:not(:hover, :focus-within) {
		opacity: 0;
		pointer-events: none;
	}
	/* Keep a single direct touch target on inactive sections. */
	.quiet > button:not([data-settings]) {
		display: none;
	}
	.canvas-handle {
		top: 0.5rem;
	}
	.handle :global(button),
	.seam {
		scroll-margin-top: 5rem;
	}
	/* Centred on the seam, half over each section. Hidden until hovered or focused. */
	.seam {
		height: 1rem;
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
			max-width: calc(100% - 4.25rem);
		}
		.handle button {
			min-width: 2rem;
		}
	}
</style>
