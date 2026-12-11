<script lang="ts">
	import { trialEnabled } from '#lib/page-editor/trial-enabled.ts';
	import { Button, Modal } from '@atmo-dev/kit';
	import { user } from '#lib/atproto/index.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';

	// The two ways in, side by side: new here, or back to edit. Signed in: straight to the editor.
	let { class: className = '' }: { class?: string } = $props();

	const actor = $derived(user.profile?.handle ?? user.did);
	let choosing = $state(false);
	const big = 'min-h-13 px-7 text-base';
</script>

<!-- Both states share one grid cell, so the page does not move when the browser learns who is
     signed in (/api/session): the cell is as tall as the taller one. -->
<div class={['grid justify-items-center', className]}>
	<div
		class={[
			'col-start-1 row-start-1 flex flex-wrap items-center justify-center gap-3',
			!(user.isLoggedIn && actor) && 'invisible'
		]}
		aria-hidden={!(user.isLoggedIn && actor)}
	>
		{#if user.isLoggedIn && actor}
			<Button size="lg" class={big} href="/{actor}/edit">Edit your website</Button>
			<Button size="lg" variant="secondary" class={big} href="/p/{actor}">View it</Button>
		{/if}
	</div>
	<div
		class={[
			'col-start-1 row-start-1 flex flex-col items-center gap-4',
			(user.isLoggedIn || user.pending) && 'invisible'
		]}
		aria-hidden={user.isLoggedIn || user.pending}
	>
		<div class="flex flex-col items-center gap-2">
			<Button
				size="lg"
				class={big}
				onclick={() => (trialEnabled ? (choosing = true) : atProtoLoginModalState.show())}
			>
				Make your website
			</Button>
			<span class="text-base-500 text-sm">
				{trialEnabled ? 'Try it without signing in.' : "It's free."}
			</span>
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
	</div>
</div>
{#if trialEnabled}
	<Modal
		bind:open={choosing}
		title="Make your website"
		description="Sign in to start with your profile, or make a draft in this browser first."
	>
		<div class="grid gap-3">
			<Button
				onclick={() => {
					choosing = false;
					atProtoLoginModalState.show();
				}}
			>
				Sign in
			</Button><Button variant="secondary" href="/edit/try">Try without signing in</Button>
			<p class="text-base-500 text-center text-sm">You’ll need an account to publish.</p>
		</div>
	</Modal>
{/if}
