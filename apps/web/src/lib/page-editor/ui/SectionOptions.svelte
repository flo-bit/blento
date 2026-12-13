<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { sectionLook } from '#lib/page/section-look.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import SectionSurface from './SectionSurface.svelte';
	import WidthChoice from './WidthChoice.svelte';
	let { ed, node, fixed }: { ed: EditorState; node: PageNode; fixed: boolean } = $props();
	const look = $derived(sectionLook(node));
</script>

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
