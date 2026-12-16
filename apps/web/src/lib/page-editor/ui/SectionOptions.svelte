<script lang="ts">
	import { Button, Checkbox, Label, Select } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { isBoard } from '#lib/page/board.ts';
	import { sectionLook } from '#lib/page/section-look.ts';
	import { kindOf } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import SectionSurface from './SectionSurface.svelte';
	import WidthChoice from './WidthChoice.svelte';
	let { ed, node, fixed }: { ed: EditorState; node: PageNode; fixed: boolean } = $props();
	const look = $derived(sectionLook(node));
	const images = $derived(
		ed.content
			.filter((section) => kindOf(section) === 'grid' && !isBoard(section))
			.flatMap((section) =>
				(section.children ?? []).filter(
					(child) => ed.typeOf(child)?.cardType === 'image' && !ed.settingsOf(child).href
				)
			)
	);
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
{#if kindOf(node) === 'links'}
	<Label>
		<Checkbox
			checked={!!look.playAudio}
			onchange={(event) =>
				ed.setSectionLook(
					node,
					event.currentTarget.checked
						? { playAudio: true }
						: { playAudio: undefined, audioCover: undefined }
				)}
		/>Play audio links
	</Label>
	{#if look.playAudio && images.length}
		<label class="grid gap-1.5 text-sm">
			Cover image
			<Select
				value={look.audioCover ?? ''}
				onchange={(event) =>
					ed.setSectionLook(node, { audioCover: event.currentTarget.value || undefined })}
			>
				<option value="">None</option>
				{#each images as image, i (image.id)}<option value={image.id}>
						{image.label || ed.settingsOf(image).alt || `Image ${i + 1}`}
					</option>{/each}
			</Select>
		</label>
	{/if}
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
