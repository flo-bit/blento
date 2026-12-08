<script lang="ts">
	/**
	 * A section of a Sections page in the editor: a small toolbar on hover or focus to move it, set
	 * its width and remove it.
	 */
	import { Icon } from '@atmo-dev/kit';
	import ArrowDown from '@sketchyicons/svelte/icons/arrow-down';
	import ArrowUp from '@sketchyicons/svelte/icons/arrow-up';
	import Trash from '@sketchyicons/svelte/icons/trash-2';
	import type { Snippet } from 'svelte';
	import type { Width } from '../stack.ts';
	import Segmented from './Segmented.svelte';

	let {
		name,
		index,
		count,
		width,
		active,
		onmove,
		onwidth,
		onremove,
		children
	}: {
		/** What the section is, for labels: "Text", "Links". */
		name: string;
		index: number;
		count: number;
		/** Undefined: the section has no width to set (the profile). */
		width?: Width;
		active: boolean;
		onmove: (by: number) => void;
		onwidth: (width: Width) => void;
		onremove?: () => void;
		children: Snippet;
	} = $props();

	// Full draws like Normal on the published page, so it is not offered; a stored one shows as Wide.
	const WIDTHS = [
		{ value: 'narrow', label: 'Narrow' },
		{ value: 'normal', label: 'Wide' }
	] as const;

	const tool =
		'text-base-600 dark:text-base-300 hover:bg-base-200 dark:hover:bg-base-800 hover:text-base-900 dark:hover:text-base-50 rounded-lg p-1.5 disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-accent-500 focus-visible:outline-2';
</script>

<section
	aria-label={name}
	class={[
		'group/section pointer-events-auto relative rounded-3xl outline-offset-4 transition-[outline-color]',
		'focus-within:outline-base-200 hover:outline-base-200 dark:focus-within:outline-base-800 dark:hover:outline-base-800 outline-2 outline-transparent',
		active && 'outline-base-200! dark:outline-base-800!'
	]}
>
	<div
		role="toolbar"
		aria-label="{name} section"
		class={[
			'bg-base-50 dark:bg-base-900 border-base-200 dark:border-base-800 pointer-events-auto absolute -top-4 right-3 z-20 flex items-center gap-0.5 rounded-xl border p-0.5 shadow-sm',
			'opacity-0 transition-opacity group-focus-within/section:opacity-100 group-hover/section:opacity-100 pointer-coarse:opacity-100',
			active && 'opacity-100'
		]}
	>
		<button
			type="button"
			class={tool}
			aria-label="Move {name} up"
			disabled={index === 0}
			onclick={() => onmove(-1)}
		>
			<Icon img={ArrowUp} size={15} />
		</button>
		<button
			type="button"
			class={tool}
			aria-label="Move {name} down"
			disabled={index === count - 1}
			onclick={() => onmove(1)}
		>
			<Icon img={ArrowDown} size={15} />
		</button>
		{#if width}
			<span class="mx-0.5 hidden sm:inline-flex">
				<Segmented
					size="xs"
					label="Width"
					options={WIDTHS}
					value={width === 'full' ? 'normal' : width}
					onchange={onwidth}
				/>
			</span>
		{/if}
		{#if onremove}
			<button type="button" class={tool} aria-label="Remove {name}" onclick={onremove}>
				<Icon img={Trash} size={15} />
			</button>
		{/if}
	</div>

	{@render children()}
</section>
