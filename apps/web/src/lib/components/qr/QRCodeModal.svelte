<script lang="ts">
	import { Modal } from '@atmo-dev/kit';
	import ShareLink, { shareDialog } from './ShareLink.svelte';

	export type QRContext = {
		title?: string;
		icon?: string;
		iconColor?: string;
	};

	let {
		open = $bindable(false),
		href,
		context = {}
	}: {
		open: boolean;
		href: string;
		context?: QRContext;
	} = $props();
</script>

<Modal
	bind:open
	title={context.title || 'Share link'}
	class="max-w-sm [overflow-wrap:anywhere] [&_h2]:line-clamp-2 {shareDialog}"
>
	{#key href}
		<ShareLink {href} icon={context.icon} iconColor={context.iconColor} />
	{/key}
</Modal>
