<script lang="ts">
	import { Modal } from '@atmo-dev/kit';
	import QRCodeDisplay from '#lib/page/components/QRCodeDisplay.svelte';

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

<Modal bind:open title={context.title || 'QR code'} class="max-w-sm">
	<div class="flex flex-col items-center justify-center gap-4">
		<div class="flex items-center justify-center overflow-hidden rounded-2xl">
			<QRCodeDisplay
				url={href}
				icon={context.icon}
				iconColor={context.iconColor}
				class="size-[min(70vw,320px)] sm:size-72"
			/>
		</div>
	</div>
</Modal>
