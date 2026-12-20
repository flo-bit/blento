<script lang="ts">
	import { page } from '$app/state';
	import { Button, Icon, Modal } from '@atmo-dev/kit';
	import { Pencil, Share2 } from '@sketchyicons/svelte';
	import { user } from '#lib/atproto/auth.svelte.ts';
	import ShareLink, { shareDialog } from '#lib/components/qr/ShareLink.svelte';
	import { publicActor, publishedHref } from '#lib/components/qr/website.ts';
	import { safePath } from '../store/links.ts';
	import type { AtmoView } from '#lib/page/types.ts';
	import { safeHref } from '#lib/page/safe.ts';

	let { view, publication, avatar }: { view: AtmoView; publication?: string; avatar?: unknown } =
		$props();
	// The shared copy never knows the viewer. Only the canonical public route
	// has a /p/ base, unlike a demo, the editor, or a site on its own host.
	const owner = $derived(
		user.isLoggedIn &&
			user.did === view.did &&
			!view.empty &&
			!page.data.customDomain &&
			!page.url.searchParams.has('preset') &&
			!page.url.searchParams.has('og-render') &&
			view.base.startsWith('/p/') &&
			publicActor(view.did) &&
			(page.url.pathname === view.base || page.url.pathname.startsWith(`${view.base}/`))
	);
	const path = $derived(owner && safePath(page.url.pathname.slice(view.base.length) || '/'));
	let open = $state(false);
	let trigger = $state<HTMLButtonElement | HTMLAnchorElement | null>(null);
	let address = $state.raw<ReturnType<typeof publishedHref>>();
</script>

{#if path}
	<div class="h-[calc(4rem+env(safe-area-inset-bottom))] print:hidden"></div>
	<div
		class="bg-base-50/95 text-base-950 dark:bg-base-900/95 dark:text-base-50 fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex items-center rounded-full p-1 font-sans shadow-lg ring-1 ring-black/10 backdrop-blur-md dark:ring-white/15 print:hidden"
	>
		<Button
			variant="ghost"
			class="min-h-11 rounded-full text-inherit"
			href={safeHref(`/${view.did}/edit`)}
		>
			<Icon img={Pencil} size={16} /><span class="max-sm:sr-only">Edit website</span>
		</Button>
		<span class="h-4 w-px bg-current opacity-20"></span>
		<Button
			variant="ghost"
			class="min-h-11 rounded-full text-inherit"
			aria-haspopup="dialog"
			bind:ref={trigger}
			onclick={() => {
				if (!path) return;
				address = publishedHref(view.did, path, publication);
				open = true;
			}}
		>
			<Icon img={Share2} size={16} /><span class="max-sm:sr-only">Share</span>
		</Button>
	</div>
	<Modal
		bind:open
		title="Share website"
		class="max-w-md p-5 sm:p-6 {shareDialog}"
		onCloseAutoFocus={(event) => {
			event.preventDefault();
			trigger?.focus({ preventScroll: true });
		}}
	>
		{#await address}
			<p role="status">Checking address…</p>
		{:then link}
			{@const href = safeHref(link)}
			{#if href}
				<ShareLink
					{href}
					website={{
						did: view.did,
						view,
						avatar,
						title: view.title,
						image: view.openGraphImage ?? view.shareImage
					}}
				/>
			{:else}
				<p role="alert">Your sign-in changed. Reload this page.</p>
			{/if}
		{/await}
	</Modal>
{/if}
