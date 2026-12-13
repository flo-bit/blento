<script lang="ts">
	import { trialEnabled } from '#lib/page-editor/trial-enabled.ts';
	import { Button } from '@atmo-dev/kit';
	import { user } from '#lib/atproto/index.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
	const actor = $derived(user.profile?.handle ?? user.did);
	const primary =
		'min-h-13 rounded-full bg-zinc-950 px-6 text-base text-white hover:bg-blue-700 active:bg-blue-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-blue-200';
</script>

<div class="flex min-h-13 flex-wrap items-center justify-center gap-2 min-[851px]:justify-start">
	{#if user.isLoggedIn && actor}
		<Button size="lg" class={primary} href="/{actor}/edit">Edit your website</Button>
		<Button variant="secondary" class="rounded-full" href="/p/{actor}">View it</Button>
	{:else}
		<div class:invisible={user.pending || user.isLoggedIn}>
			<Button
				size="lg"
				class={primary}
				href={trialEnabled ? '/edit/try' : undefined}
				onclick={trialEnabled ? undefined : () => atProtoLoginModalState.show()}
				data-sveltekit-preload-data="false"
				data-sveltekit-preload-code="false"
			>
				Make yours for free <svg
					aria-hidden="true"
					width="21"
					height="21"
					viewBox="0 0 24 24"
					stroke="currentColor"
					fill="none"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M4 12h16m-7-7 7 7-7 7" />
				</svg>
			</Button>
			{#if trialEnabled}<p
					class="mt-2 text-center text-sm tracking-normal text-zinc-600 dark:text-zinc-400"
				>
					No sign-in to try. Sign in to publish.
				</p>{/if}
		</div>
	{/if}
</div>
