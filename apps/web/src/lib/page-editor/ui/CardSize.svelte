<script lang="ts">
	import { IconButton } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import { cellOf } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { presetsFor } from '../canvas/rules.ts';

	let { ed, node }: { ed: EditorState; node: PageNode } = $props();
	let type = $derived(ed.typeOf(node));
	const arrangement = $derived(ed.gridArrangement(ed.find(node.id)?.parent));
	let sizes = $derived(
		type?.size?.resizable === false
			? []
			: presetsFor(type && CardDefinitionsByType[type.cardType], arrangement === 'default')
	);
</script>

{#if sizes.length > 1}
	{@const cell = cellOf(node, arrangement)}
	<div role="toolbar" aria-label="Card size" class="flex justify-center gap-1">
		{#each sizes as size (size.label)}
			<IconButton
				size="sm"
				label={size.label}
				aria-pressed={cell.width === size.width && cell.height === size.height}
				class="aria-pressed:text-accent-700 dark:aria-pressed:text-accent-300"
				onclick={() => ed.resize(node, size.width, size.height)}
			>
				<span
					class="rounded-[3px] bg-current"
					style:width="{size.w * 5}px"
					style:height="{size.h * 5}px"
				></span>
			</IconButton>
		{/each}
	</div>
{/if}
