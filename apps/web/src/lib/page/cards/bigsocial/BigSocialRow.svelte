<script lang="ts">
	import type { CardSection } from '../../sections.ts';
	import type { Item } from '../../types.ts';
	import BigSocialView from './BigSocialView.svelte';
	let {
		item,
		section,
		editing = false
	}: { item: Item; section: CardSection; editing?: boolean } = $props();
</script>

<BigSocialView
	rowId={item.id}
	compact={section.compact}
	data={{ settings: item.cardData, color: item.color }}
	{editing}
/>
