<script lang="ts">
	import { Icon, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { Check } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { EditorState } from '../editor.svelte.ts';
	import { kindOf } from '../document.ts';
	let { ed, node }: { ed: EditorState; node?: PageNode } = $props();
	const layouts = [
		{
			id: 'grid',
			name: 'Grid',
			cells: ['row-span-2 col-span-2', 'col-span-2', 'col-span-2', 'col-span-3', '']
		},
		{ id: 'links', name: 'List', cells: ['col-span-4', 'col-span-4', 'col-span-4'] }
	] as const;
	// An empty page shows a grid until the first card or an explicit layout choice.
	let current = $derived(node ? kindOf(node) : 'grid');
</script>

<ToggleGroup
	aria-label="Layout"
	class="grid w-full grid-cols-2 gap-2 bg-transparent! p-0 shadow-none!"
	bind:value={
		() => current,
		(value) => {
			const layout = layouts.find((entry) => entry.id === value);
			if (!layout || layout.id === current) return;
			if (node) ed.setLayout(node, layout.id);
			else ed.addSection(layout.id);
		}
	}
>
	{#each layouts as layout (layout.id)}
		{@const chosen = current === layout.id}
		<ToggleGroupItem
			value={layout.id}
			class="group border-base-300 hover:border-base-400 dark:border-base-700 dark:hover:border-base-500 data-[state=on]:border-accent-500 data-[state=on]:bg-accent-500/5! data-[state=on]:ring-accent-500 grid gap-2 rounded-xl! border p-2 text-left transition-colors data-[state=on]:ring-1"
		>
			<span aria-hidden="true" class="grid h-16 w-full grid-cols-4 grid-rows-3 gap-1 p-1">
				{#each layout.cells as span, i (i)}
					<span
						class={[
							span,
							'rounded-[4px] transition-colors',
							i === 0 && chosen ? 'bg-accent-500' : 'bg-base-200 dark:bg-base-700',
							chosen && i > 0 && 'bg-accent-500/25!'
						]}
					></span>
				{/each}
			</span>
			<span class="flex items-center justify-between px-1 pb-0.5 text-[.8125rem] font-medium">
				{layout.name}{#if chosen}<Icon img={Check} size={15} />{/if}
			</span>
		</ToggleGroupItem>
	{/each}
</ToggleGroup>
