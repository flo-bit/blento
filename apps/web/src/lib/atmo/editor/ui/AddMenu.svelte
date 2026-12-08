<script lang="ts">
	/** The add button of a Sections page: a new section of a kind, or a card for the grid in use. */
	import { Icon, Popover } from '@atmo-dev/kit';
	import LayoutGrid from '@sketchyicons/svelte/icons/layout-grid';
	import Link from '@sketchyicons/svelte/icons/link';
	import List from '@sketchyicons/svelte/icons/list';
	import Plus from '@sketchyicons/svelte/icons/plus';
	import Type from '@sketchyicons/svelte/icons/type';
	import type { NewSection } from '../stack.ts';

	let {
		oncard,
		onsection,
		class: className
	}: {
		/** Undefined: the page has no grid to add a card to. */
		oncard?: () => void;
		onsection: (kind: NewSection) => void;
		class?: unknown;
	} = $props();

	let open = $state(false);

	const kinds = [
		{ kind: 'text', label: 'Text', icon: Type },
		{ kind: 'links', label: 'Links', icon: Link },
		{ kind: 'grid', label: 'Cards', icon: LayoutGrid },
		{ kind: 'list', label: 'List', icon: List }
	] as const;

	const item =
		'text-base-800 dark:text-base-100 hover:bg-base-200/70 dark:hover:bg-base-800/70 focus-visible:bg-base-200/70 dark:focus-visible:bg-base-800/70 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm outline-none';
</script>

<Popover bind:open side="top" align="end" sideOffset={8} class="w-48 p-1">
	{#snippet trigger({ props })}
		<button
			{...props}
			type="button"
			class={[
				'bg-accent-500 hover:bg-accent-600 focus-visible:outline-accent-500 fixed right-4 bottom-4 z-30 flex cursor-pointer items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2',
				className
			]}
		>
			<Icon img={Plus} size={20} />
			Add
		</button>
	{/snippet}
	{#if oncard}
		<button
			type="button"
			class={item}
			onclick={() => {
				open = false;
				oncard?.();
			}}
		>
			<Icon img={Plus} size={16} />
			Card
		</button>
		<div class="bg-base-200 dark:bg-base-800 mx-2 my-1 h-px"></div>
	{/if}
	<p class="text-base-500 px-2.5 pt-1.5 pb-1 text-xs">New section</p>
	{#each kinds as entry (entry.kind)}
		<button
			type="button"
			class={item}
			onclick={() => {
				open = false;
				onsection(entry.kind);
			}}
		>
			<Icon img={entry.icon} size={16} />
			{entry.label}
		</button>
	{/each}
</Popover>
