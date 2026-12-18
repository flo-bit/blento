<script lang="ts">
	import { Select } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { blockEditor } from '#lib/page-blocks/editor.ts';
	import { blocks, isBlock } from '#lib/page/blocks.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { kindOf } from '../document.ts';
	import { isSimpleLayout, simpleLayouts } from '../recipes.ts';
	let { ed, node }: { ed: EditorState; node: PageNode } = $props();
	const current = $derived(kindOf(node));
	// Only the types this section's content fits, and the one it has.
	const choices = $derived(
		simpleLayouts.filter(
			(kind) =>
				(!isBlock(kind) || blockEditor(kind)) &&
				(kind === current || ed.canChangeLayout(node, kind))
		)
	);
</script>

{#if choices.length > 1}
	<label class="grid gap-1.5 text-[.8125rem]">
		Section type
		<Select
			value={current}
			onchange={(event) => {
				const kind = event.currentTarget.value;
				if (kind !== current && isSimpleLayout(kind)) ed.setLayout(node, kind);
			}}
		>
			{#each choices as kind (kind)}
				<option value={kind}>
					{kind === 'grid' ? 'Grid' : kind === 'links' ? 'List' : blocks[kind].name}
				</option>
			{/each}
		</Select>
	</label>
{/if}
