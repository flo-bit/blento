<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import { user } from '#lib/atproto/auth.svelte.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';

	// The one action: sign in, or go to your editor when you already are.
	let { label = 'Make your page', class: className = '' }: { label?: string; class?: string } =
		$props();

	const own = $derived.by(() => {
		if (!user.isLoggedIn) return;
		const handle = user.profile?.handle;
		return `/${handle && handle !== 'handle.invalid' ? handle : user.did}`;
	});
</script>

{#if own}
	<Button href="{own}/edit" size="lg" class={className}>Edit your page</Button>
{:else}
	<Button size="lg" class={className} onclick={() => atProtoLoginModalState.show()}>
		{label}
	</Button>
{/if}
