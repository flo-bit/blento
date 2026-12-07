<script lang="ts">
	import '../app.css';

	import { Tooltip } from 'bits-ui';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import Toaster from '#lib/components/ui/Toaster.svelte';
	import { toast } from '#lib/components/ui/toast.ts';
	import YoutubeVideoPlayer, { videoPlayer } from '#lib/components/YoutubeVideoPlayer.svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import LoginModal from '#lib/atproto/LoginModal.svelte';

	let { children } = $props();
	// The homepage has the toggle in its own header.
	let showThemeToggle = $derived(
		!page.data.homepage && !/(?:\/card\/[^/]+|\/embed\/type\/[^/]+)$/.test(page.url.pathname)
	);

	// A sign-in that did not complete comes back with ?error=…: say so once, then drop it.
	const signInErrors: Record<string, string> = {
		auth_denied: 'Sign-in was cancelled.',
		auth_failed: 'Sign-in failed. Please try again.',
		permissions_missing: 'Blento needs these permissions to edit your site.'
	};
	$effect(() => {
		const message = signInErrors[page.url.searchParams.get('error') ?? ''];
		if (!message) return;
		toast.error(message);
		const url = new URL(page.url.href);
		url.searchParams.delete('error');
		url.searchParams.delete('error_code');
		goto(url, { replace: true, reset: false });
	});
</script>

<Tooltip.Provider delayDuration={300}>
	{@render children()}
</Tooltip.Provider>

{#if showThemeToggle}
	<ThemeToggle class="fixed top-2 left-2 z-10" />
{/if}

<Toaster />

{#if videoPlayer.id}
	<YoutubeVideoPlayer />
{/if}

<LoginModal />
