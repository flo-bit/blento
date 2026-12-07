<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import { user } from '#lib/atproto/index.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';

	// The two ways in, side by side: new here, or back to edit. Signed in: straight to the editor.
	let { class: className = '' }: { class?: string } = $props();

	const actor = $derived(user.profile?.handle ?? user.did);
	const big = 'min-h-13 px-7 text-base';
</script>

<div class={['flex flex-col items-center gap-4', className]}>
	{#if user.isLoggedIn && actor}
		<div class="flex flex-wrap justify-center gap-3">
			<Button size="lg" class={big} href="/{actor}/edit">Edit your website</Button>
			<Button size="lg" variant="secondary" class={big} href="/p/{actor}">View it</Button>
		</div>
	{:else}
		<div class="flex flex-col items-center gap-2">
			<Button size="lg" class={big} onclick={() => atProtoLoginModalState.show()}>
				Make your website
			</Button>
			<span class="text-base-500 text-sm">It's free.</span>
		</div>
		<p class="text-base-600 dark:text-base-400 text-sm">
			Already have one?
			<button
				type="button"
				class="text-base-950 dark:text-base-50 decoration-accent-400 cursor-pointer font-medium underline decoration-2 underline-offset-4 hover:decoration-wavy"
				onclick={() => atProtoLoginModalState.show()}
			>
				Sign in to edit it
			</button>
		</p>
	{/if}
</div>
