<script lang="ts">
	import { Icon, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { Check } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { EditorState } from '../editor.svelte.ts';
	import { kindOf } from '../document.ts';
	import { simpleLayouts } from '../recipes.ts';
	import { blockEditor } from '#lib/page-blocks/editor.ts';
	import { blocks, isBlock } from '#lib/page/blocks.ts';
	import SectionSample from './SectionSample.svelte';
	let { ed, node }: { ed: EditorState; node: PageNode } = $props();
	const current = $derived(kindOf(node) === 'carousel' ? 'gallery' : kindOf(node));
	// Returning to a photo presentation is safe only while every child still fits.
	const tiles = $derived(!ed.canChangeLayout(node, 'gallery') ? 'Grid' : undefined);
	const layouts = $derived(
		simpleLayouts.filter(
			(kind) =>
				kind !== 'carousel' &&
				(!isBlock(kind) || blockEditor(kind)) &&
				(current === kind || ed.canChangeLayout(node, kind, kind === 'gallery' ? tiles : undefined))
		)
	);
	// Scroll just this row, not the canvas behind a newly opened sheet.
	function reveal(item: HTMLElement) {
		const row = item.parentElement!;
		row.scrollLeft = item.offsetLeft - (row.clientWidth - item.offsetWidth) / 2;
	}
</script>

{#if layouts.length > 1}
	<div class="grid min-w-0 gap-1">
		<span class="text-sm font-medium">Layout</span>
		<ToggleGroup
			aria-label="Layout"
			onfocusin={(event) => {
				// The popover initially focuses the first tab stop, which may be offscreen.
				const row = event.currentTarget;
				if (event.relatedTarget instanceof Node && row.contains(event.relatedTarget)) return;
				if (event.target instanceof Element && event.target.matches(':active')) return;
				row.querySelector<HTMLElement>('[aria-checked=true]')?.focus();
			}}
			class="relative flex w-full min-w-0 flex-nowrap gap-2 overflow-x-auto overscroll-x-contain rounded-none bg-transparent! p-1 shadow-none!"
			bind:value={
				() => current,
				(value) => {
					const kind = layouts.find((entry) => entry === value);
					if (kind && kind !== current)
						ed.setLayout(node, kind, kind === 'gallery' ? tiles : undefined);
				}
			}
		>
			{#each layouts as kind (kind)}
				<ToggleGroupItem
					value={kind}
					{@attach current === kind ? reveal : undefined}
					class="group/sample border-base-300 hover:border-base-400 dark:border-base-700 dark:hover:border-base-500 data-[state=on]:border-accent-500 data-[state=on]:bg-accent-500/5! data-[state=on]:ring-accent-500 grid w-26 shrink-0 gap-1 rounded-xl! border p-1.5 text-left transition-colors data-[state=on]:ring-1"
				>
					<SectionSample {kind} />
					<span class="flex items-center justify-between gap-0.5 px-1 pb-0.5 text-xs font-medium">
						{kind === 'grid' ? 'Grid' : kind === 'links' ? 'List' : blocks[kind].name}
						{#if current === kind}<Icon img={Check} size={14} />{/if}
					</span>
				</ToggleGroupItem>
			{/each}
		</ToggleGroup>
	</div>
{/if}
