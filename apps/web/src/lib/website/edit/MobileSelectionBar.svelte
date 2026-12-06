<script lang="ts">
	import { dev } from '$app/env';
	import { user } from '#lib/atproto/index.ts';
	import type { WebsiteData } from '#lib/types.ts';
	import { Icon, IconButton } from '@atmo-dev/kit';
	import SlidersHorizontal from '@sketchyicons/svelte/icons/sliders-horizontal';
	import Trash from '@sketchyicons/svelte/icons/trash';
	import X from '@sketchyicons/svelte/icons/x';

	let {
		data,
		visible,
		onopensettings,
		ondelete,
		ondeselect
	}: {
		data: WebsiteData;
		visible: boolean;
		onopensettings: () => void;
		ondelete: () => void;
		ondeselect: () => void;
	} = $props();
</script>

<!-- What a phone has instead of the hover controls on a card. -->
{#if visible && (dev || (user.isLoggedIn && user.profile?.did === data.did))}
	<div
		role="toolbar"
		aria-label="Selected card"
		class="border-base-300 dark:border-base-800 bg-base-50 dark:bg-base-900 fixed bottom-4 left-4 z-50 flex items-center gap-0.5 rounded-full border p-1 shadow-lg"
	>
		<IconButton label="Card settings" class="rounded-full" onclick={onopensettings}>
			<Icon img={SlidersHorizontal} size={18} />
		</IconButton>
		<IconButton
			label="Delete card"
			class="rounded-full text-rose-700 dark:text-rose-300"
			onclick={ondelete}
		>
			<Icon img={Trash} size={18} />
		</IconButton>
		<IconButton label="Deselect card" class="rounded-full" onclick={ondeselect}>
			<Icon img={X} size={18} />
		</IconButton>
	</div>
{/if}
