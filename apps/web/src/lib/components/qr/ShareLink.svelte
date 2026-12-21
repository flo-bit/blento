<script module lang="ts">
	// Kit centers dialogs, so reserve the larger safe inset on both sides.
	export const shareDialog =
		'max-h-[calc(100dvh-2*max(1.5rem,env(safe-area-inset-top),env(safe-area-inset-bottom)))] w-[calc(100%-2*max(1rem,env(safe-area-inset-left),env(safe-area-inset-right)))] pointer-coarse:[&_header_button]:size-11';
</script>

<script lang="ts">
	import { Button, Icon } from '@atmo-dev/kit';
	import { Check, Copy, Download, Share2, ArrowUpRight } from '@sketchyicons/svelte';
	import QRCodeDisplay from '#lib/page/components/QRCodeDisplay.svelte';
	import { publicWebsite, type PublishedWebsite } from './website.ts';

	let {
		href,
		icon,
		iconColor,
		website,
		onshare,
		editor = false,
		showView = false
	}: {
		href: string;
		icon?: string;
		iconColor?: string;
		website?: PublishedWebsite;
		onshare?: (action: 'share_copy' | 'share_native') => void;
		editor?: boolean;
		showView?: boolean;
	} = $props();
	let png = $state('');
	let story = $state('');
	let failed = $state(false);
	let status = $state('');
	let copied = $state(0);
	let attempt = 0;
	const nativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
	const allowed = $derived(!website || publicWebsite(href));

	$effect(() => {
		if (!website || !allowed) return;
		const site = website;
		const link = href;
		const controller = new AbortController();
		failed = false;
		story = '';
		void import('./story.ts')
			.then(({ storyImage }) => storyImage(link, site, controller.signal))
			.then((blob) => {
				if (!controller.signal.aborted) story = URL.createObjectURL(blob);
			})
			.catch(() => {
				if (!controller.signal.aborted) failed = true;
			});
		return () => {
			controller.abort();
			if (story) URL.revokeObjectURL(story);
		};
	});

	$effect(() => {
		if (!copied) return;
		const timer = setTimeout(() => (copied = 0), 1800);
		return () => clearTimeout(timer);
	});

	async function copy() {
		const id = ++attempt;
		try {
			await navigator.clipboard.writeText(href);
			onshare?.('share_copy');
			if (id !== attempt) return;
			status = '';
			copied = id;
		} catch {
			if (id !== attempt) return;
			copied = 0;
			status = 'Select the link above to copy it.';
		}
	}

	async function share() {
		const id = ++attempt;
		copied = 0;
		status = '';
		try {
			await navigator.share({ url: href });
			onshare?.('share_native');
		} catch (error) {
			if (id === attempt && !(error instanceof Error && error.name === 'AbortError')) {
				status = 'Couldn’t share. Copy the link instead.';
			}
		}
	}
</script>

{#snippet qr()}
	<QRCodeDisplay
		url={href}
		{icon}
		iconColor={website ? '#18181b' : iconColor}
		onpng={(url) => (png = url)}
		class={website
			? 'aspect-square w-full max-w-[min(10rem,26dvh)]'
			: 'aspect-square w-full max-w-[min(16rem,48dvh)]'}
	/>
{/snippet}

{#if allowed}
	<div class="grid min-w-0 justify-items-center gap-3 text-center text-sm">
		{#if !website}{@render qr()}{/if}
		<bdi class="max-h-24 max-w-full overflow-y-auto wrap-anywhere select-all">{href}</bdi>
		{#if website && showView}
			<Button class="min-h-12 w-full" {href} target="_blank" rel="noopener">
				View website <Icon img={ArrowUpRight} size={18} />
			</Button>
		{/if}
		<div class="flex w-full flex-wrap gap-2">
			<Button
				variant={showView ? 'secondary' : 'primary'}
				class="min-h-11 flex-1"
				data-autofocus
				onclick={copy}
			>
				{#if website}<Icon img={editor && copied ? Check : Copy} size={16} />{/if}
				<span class="grid">
					<span class="col-start-1 row-start-1" class:invisible={!!copied}>Copy link</span>
					<span class="col-start-1 row-start-1" class:invisible={!copied}>Copied</span>
				</span>
			</Button>
			{#if nativeShare}
				<Button variant="secondary" class="min-h-11 flex-1" onclick={share}>
					{#if website}<Icon img={Share2} size={16} />{/if}Share
				</Button>
			{/if}
		</div>
		<p role="status" class:sr-only={!status}>{status || (copied ? 'Link copied' : '')}</p>
		{#if website}
			<Button
				variant="secondary"
				class="min-h-11 w-full"
				href="https://bsky.app/intent/compose?text={encodeURIComponent(href)}"
				target="_blank"
				rel="noopener noreferrer"
			>
				Share on Bluesky <Icon img={ArrowUpRight} size={16} />
			</Button>
			<div class="mt-2 grid w-full grid-cols-2 gap-3">
				<div class="grid grid-rows-[1fr_auto] justify-items-center gap-2">
					<div
						class="bg-base-100 dark:bg-base-800 grid min-h-[min(11rem,28dvh)] w-full place-items-center rounded-xl p-2"
					>
						{@render qr()}
					</div>
					<Button
						variant="ghost"
						class="min-h-11 w-full px-1"
						href={png}
						disabled={!png}
						download="qr-code.png"
						aria-label="Download QR code"
					>
						<Icon img={Download} size={16} />QR code
					</Button>
				</div>
				<div class="grid grid-rows-[1fr_auto] justify-items-center gap-2">
					<div
						class="bg-base-100 dark:bg-base-800 grid min-h-[min(11rem,28dvh)] w-full place-items-center rounded-xl p-2"
					>
						{#if story}
							<img
								class="h-[min(10rem,26dvh)] rounded-md shadow-sm"
								src={story}
								alt="Story preview"
							/>
						{:else}
							<span class="text-xs" role="status">
								{failed ? 'Story unavailable' : 'Drawing story…'}
							</span>
						{/if}
					</div>
					<Button
						variant="ghost"
						class="min-h-11 w-full px-1"
						href={story}
						disabled={!story}
						download="story.png"
						aria-label="Download story image"
					>
						<Icon img={Download} size={16} />Story image
					</Button>
				</div>
			</div>
		{:else if png}
			<Button variant="ghost" class="min-h-11 w-full" href={png} download="qr-code.png">
				Download QR code
			</Button>
		{/if}
	</div>
{:else}
	<p role="alert">No published link available.</p>
{/if}
