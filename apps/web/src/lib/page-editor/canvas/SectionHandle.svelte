<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { Ellipsis, EyeOff, GripVertical, Plus } from '@sketchyicons/svelte';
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

<div
	data-section-handle
	class={[
		'handle border-base-300 bg-base-50 text-base-700 dark:border-base-700 dark:bg-base-900 dark:text-base-200 absolute -top-[31px] left-3 z-10 flex h-7 max-w-[calc(100%-1.5rem)] items-center rounded-full border shadow-sm motion-safe:transition-opacity',
		!current &&
			!touch &&
			!hidden &&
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
