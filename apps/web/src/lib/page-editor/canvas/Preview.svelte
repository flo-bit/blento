<script lang="ts">
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Leaf, ViewNode } from '#lib/page/types.ts';
	import Section from '#lib/atmo/view/Section.svelte';
	import { blockOptions, isBlock } from '#lib/page/blocks.ts';
	import { sections } from '#lib/page/sections.ts';
	import { isBoard } from '#lib/page/board.ts';
	import { publicLook, sectionLook } from '#lib/page/section-look.ts';
	import { kindOf } from '../document.ts';

	let {
		section,
		leaves,
		stored,
		phone,
		solo = false
	}: {
		section: PageNode;
		leaves: Map<string, Leaf | null>;
		stored?: ViewNode;
		phone: boolean;
		solo?: boolean;
	} = $props();
	let kind = $derived(kindOf(section));
	let layout = $derived(sections[kind]);
	let common = $derived({
		id: section.id,
		sectionKind: kind,
		...(isBlock(kind) && { options: blockOptions(section) }),
		width:
			(sectionLook(section).width ?? section.style?.width) === 'narrow'
				? ('narrow' as const)
				: undefined,
		children: (section.children ?? []).flatMap((child) => leaves.get(child.id) ?? [])
	});
</script>

{#if layout.view === 'grid'}
	<Section
		isMobile={phone}
		{solo}
		node={{
			...common,
			type: 'grid',
			rows: 'square',
			columns: { wide: 8, narrow: 8 },
			placed: true,
			...(isBoard(section) && { board: true, frame: publicLook(sectionLook(section)) }),
			...(kind === 'canvas' && {
				canvas: (section.style as { canvas?: unknown } | undefined)?.canvas ?? {},
				frame: publicLook(sectionLook(section))
			})
		}}
	/>
{:else if layout.view === 'flow'}
	<Section isMobile={phone} node={{ ...common, type: 'flow', horizontal: false, wrap: false }} />
{:else if kind === 'text'}
	{@const leaf = leaves.get(section.id)}
	{#if leaf}<Section isMobile={phone} node={{ ...leaf, width: common.width }} />{/if}
{:else if stored && stored.type !== 'profile'}
	<Section isMobile={phone} node={stored} />
{:else}
	<p class="text-base-500 p-6 text-center text-sm">Live content isn’t available in this preview.</p>
{/if}
