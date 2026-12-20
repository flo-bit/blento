<script module lang="ts">
	// Kit centers dialogs, so reserve the larger safe inset on both sides.
	export const shareDialog =
		'max-h-[calc(100dvh-2*max(1.5rem,env(safe-area-inset-top),env(safe-area-inset-bottom)))] pointer-coarse:[&_header_button]:size-11';
</script>

<script lang="ts">
	import { Button, Icon } from '@atmo-dev/kit';
	import { ArrowUpRight, Copy, Share2 } from '@sketchyicons/svelte';
	import QRCodeDisplay from '#lib/page/components/QRCodeDisplay.svelte';

	let {
		href,
		icon,
		iconColor,
		published = false
	}: { href: string; icon?: string; iconColor?: string; published?: boolean } = $props();
	let png = $state('');
	let status = $state('');
	const nativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

	async function copy() {
		try {
			await navigator.clipboard.writeText(href);
			status = 'Link copied';
		} catch {
			status = 'Select the link above to copy it.';
		}
	}

	async function share() {
		status = '';
		try {
			await navigator.share({ url: href });
		} catch (error) {
			if (!(error instanceof Error && error.name === 'AbortError')) {
				status = 'Couldn’t share. Copy the link instead.';
			}
		}
	}
</script>

<div class="grid min-w-0 justify-items-center gap-3 text-center text-sm">
	{#if published}
		<div class="grid w-full grid-cols-2 gap-2">
			<Button class="col-span-2 min-h-12" {href} target="_blank" rel="noopener">
				View website <Icon img={ArrowUpRight} size={18} />
			</Button>
			<Button variant="secondary" class="min-h-11" onclick={copy}>
				<Icon img={Copy} size={16} />Copy link
			</Button>
			{#if nativeShare}
				<Button variant="secondary" class="min-h-11" onclick={share}>
					<Icon img={Share2} size={16} />Share
				</Button>
			{/if}
			<Button
				variant={nativeShare ? 'ghost' : 'secondary'}
				class={nativeShare ? 'col-span-2 min-h-11' : 'min-h-11'}
				onclick={() =>
					window.open(
						`https://bsky.app/intent/compose?text=${encodeURIComponent(href)}`,
						'_blank',
						'noopener,noreferrer'
					)}
			>
				Share on Bluesky
			</Button>
		</div>
	{:else}
		<QRCodeDisplay
			url={href}
			{icon}
			{iconColor}
			onpng={(url) => (png = url)}
			class="aspect-square w-full max-w-[min(16rem,48dvh)]"
		/>
		<bdi class="max-h-24 max-w-full overflow-y-auto wrap-anywhere select-all">{href}</bdi>
		<div class="flex w-full flex-wrap gap-2">
			<Button class="min-h-11 flex-1" data-autofocus onclick={copy}>Copy link</Button>
			{#if nativeShare}
				<Button variant="secondary" class="min-h-11 flex-1" onclick={share}>Share</Button>
			{/if}
		</div>
	{/if}
	<p role="status" class="empty:hidden">{status}</p>
	{#if png}
		<Button variant="ghost" class="min-h-11 w-full" href={png} download="qr-code.png">
			Download QR code
		</Button>
	{/if}
</div>
