<script lang="ts">
	import { Button, Checkbox, Label } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { isBoard } from '#lib/page/board.ts';
	import { sectionLook } from '#lib/page/section-look.ts';
	import { kindOf } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import SectionSurface from './SectionSurface.svelte';
	import WidthChoice from './WidthChoice.svelte';
	let { ed, node, fixed }: { ed: EditorState; node: PageNode; fixed: boolean } = $props();
	const look = $derived(sectionLook(node));
</script>

{#if kindOf(node) === 'grid'}
	<div class="grid gap-1 text-[.8125rem]">
		<Label>
			<Checkbox
				checked={isBoard(node)}
				onchange={(e) => ed.setBoard(node, e.currentTarget.checked)}
			/>Endless board
		</Label>
		{#if isBoard(node)}
			<p class="text-base-600 dark:text-base-400 text-xs leading-relaxed">
				Visitors drag and zoom. Open Preview to try it.
			</p>
		{/if}
	</div>
{/if}
{#if look.hidden}
	<Button
		size="sm"
		variant="secondary"
		onclick={() => ed.setSectionLook(node, { hidden: undefined })}
	>
		Show on site
	</Button>
{/if}
{#if fixed}
	<!-- Simple mode has no canvas handles. -->
	<WidthChoice width={look.width} commit={(width) => ed.setSectionLook(node, { width })} />
	<SectionSurface {ed} section={node} {look} change={(patch) => ed.setSectionLook(node, patch)} />
{/if}
