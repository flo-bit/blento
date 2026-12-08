<script lang="ts">
	import { Button, Icon, Modal } from '@atmo-dev/kit';
	import Link from '@sketchyicons/svelte/icons/link';
	import LoaderCircle from '@sketchyicons/svelte/icons/loader-circle';
	import { toast } from '#lib/components/ui/toast.ts';
	import { page as pageState } from '$app/state';

	let {
		open = $bindable(),
		success,
		handle,
		did
	}: {
		open: boolean;
		success: boolean;
		handle: string;
		did?: string;
	} = $props();

	function getShareUrl() {
		const base = typeof window !== 'undefined' ? window.location.origin : '';
		if (pageState.data.customDomain) return `${base}/`;
		if (pageState.data.canonicalUrl) return pageState.data.canonicalUrl as string;

		const actor = handle && handle !== 'handle.invalid' ? handle : (did ?? handle);
		return `${base}/p/${actor}`;
	}

	async function copyShareLink() {
		const url = getShareUrl();
		await navigator.clipboard.writeText(url);
		toast.success('Link copied');
	}
</script>

<Modal bind:open title={success ? 'Saved' : 'Saving…'} dismissible={success} class="max-w-sm">
	{#if success}
		{@const url = getShareUrl()}
		<p class="text-base-600 dark:text-base-400 -mt-2 mb-5 text-sm break-words">
			Your page is live at
			<a
				href={url}
				target="_blank"
				rel="noopener"
				class="text-accent-700 dark:text-accent-300 underline-offset-4 hover:underline"
			>
				{url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
			</a>
		</p>
		<Button class="w-full" onclick={copyShareLink}>
			<Icon img={Link} size={17} />
			Copy link
		</Button>
	{:else}
		<p class="text-base-600 dark:text-base-400 flex items-center gap-2 text-sm" role="status">
			<Icon img={LoaderCircle} size={17} class="animate-spin motion-reduce:animate-none" />
			Writing your changes to your account.
		</p>
	{/if}
</Modal>
