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
	let { ed, node }: { ed: EditorState; node?: PageNode } = $props();
	const current = $derived(node ? kindOf(node) : 'grid');
	const layouts = $derived(
		simpleLayouts
			.filter((kind) => !isBlock(kind) || blockEditor(kind))
			.map((kind) => ({
				kind,
				name: kind === 'grid' ? 'Grid' : kind === 'links' ? 'List' : blocks[kind].name,
				fits: !node || ed.canChangeLayout(node, kind)
			}))
	);
</script>

<ToggleGroup
	aria-label="Layout"
	class="grid w-full grid-cols-2 gap-2 bg-transparent! p-0 shadow-none!"
	bind:value={
		() => current,
		(value) => {
			const layout = layouts.find((entry) => entry.kind === value);
			if (!layout || layout.kind === current || !layout.fits) return;
			if (node) ed.setLayout(node, layout.kind);
			else ed.addSection(layout.kind === 'grid' ? 'grid' : 'links', layout.kind);
		}
	}
>
	{#each layouts as layout (layout.kind)}
		<ToggleGroupItem
			value={layout.kind}
			disabled={!layout.fits}
			class="group/sample border-base-300 hover:border-base-400 dark:border-base-700 dark:hover:border-base-500 data-[state=on]:border-accent-500 data-[state=on]:bg-accent-500/5! data-[state=on]:ring-accent-500 grid min-w-0 gap-1 rounded-xl! border p-1.5 text-left transition-colors disabled:opacity-40 data-[state=on]:ring-1"
		>
			<SectionSample kind={layout.kind} />
			<span class="flex items-center justify-between gap-0.5 px-1 pb-0.5 text-xs font-medium">
				{layout.name}{#if current === layout.kind}<Icon img={Check} size={14} />{/if}
			</span>
		</ToggleGroupItem>
	{/each}
</ToggleGroup>
{#if layouts.some((layout) => !layout.fits)}
	<p class="text-base-600 dark:text-base-400 text-xs leading-relaxed">
		Only layouts that fit all your content are available.
	</p>
{/if}
