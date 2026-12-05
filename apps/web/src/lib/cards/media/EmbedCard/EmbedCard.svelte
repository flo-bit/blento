<script lang="ts">
	import { safeHttpUrl } from '@atmo-dev/kit/urls';
	import { getCanEdit } from '#lib/website/data/context.ts';
	import type { ContentComponentProps } from '../../types';

	let { item }: ContentComponentProps = $props();

	let isEditing = getCanEdit();

	const src = $derived(safeHttpUrl(item.cardData.href));
</script>

{#if src}
	<iframe
		{src}
		sandbox="allow-scripts"
		referrerpolicy="no-referrer"
		class={['absolute inset-0 h-full w-full', isEditing() && 'pointer-events-none']}
		title=""
	></iframe>
{/if}
