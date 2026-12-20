<script lang="ts">
	import '../app.css';

	import { Tooltip } from 'bits-ui';
	import SystemMode from '#lib/components/ui/SystemMode.svelte';
	import Toaster from '#lib/components/ui/Toaster.svelte';
	import { toast } from '#lib/components/ui/toast.ts';
	import YoutubeVideoPlayer, { videoPlayer } from '#lib/components/YoutubeVideoPlayer.svelte';
	import { page } from '$app/state';
	import { cancelPublish } from '#lib/page-editor/publish-intent.ts';
	import { goto } from '$app/navigation';
	import LoginModal from '#lib/atproto/LoginModal.svelte';
	import { PUBLIC_HOMEPAGE } from '$app/env/public';

	let { children } = $props();

	// atmo.page's own icon (static/atmo, scripts/generate-favicons.mjs) on its own pages: the
	// homepage, sign-in and legal pages. Sites keep their icons; blento.app keeps favicon.ico.
	const appIcon = $derived(
		PUBLIC_HOMEPAGE === '1' &&
			(page.data.homepage || /^\/\((?:auth|legal)\)/.test(page.route.id ?? ''))
	);
	// Light or dark as the system has it, the homepage included; a site with a fixed mode sets its
	// own. Card and embed paths get neither, as before.
	let systemMode = $derived(!/(?:\/card\/[^/]+|\/embed\/type\/[^/]+)$/.test(page.url.pathname));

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
		if (url.pathname === '/login') {
			cancelPublish();
			url.searchParams.delete('publish');
		}
		goto(url, { replace: true, reset: false });
	});
</script>

<svelte:head>
	{#if appIcon}
		<link rel="icon" href="/atmo/favicon.svg" type="image/svg+xml" />
		<link rel="icon" href="/atmo/favicon-32x32.png" sizes="32x32" type="image/png" />
		<link rel="apple-touch-icon" href="/atmo/apple-touch-icon.png" />
		<link rel="manifest" href="/atmo/site.webmanifest" />
	{/if}
</svelte:head>

<Tooltip.Provider delayDuration={300}>
	{@render children()}
</Tooltip.Provider>

{#if systemMode}
	<SystemMode />
{/if}

<Toaster />

{#if videoPlayer.id}
	<YoutubeVideoPlayer />
{/if}

<LoginModal />
