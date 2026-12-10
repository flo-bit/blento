<script lang="ts">
	import { user } from '#lib/atproto/auth.svelte.ts';
	import Button from '#lib/page/components/Button.svelte';

	// The page is the same for everyone; the button appears once the browser knows the owner is
	// signed in (`/api/session`). Fixed in a corner, so nothing on the page moves when it does.
	let { did, handle }: { did: string; handle: string } = $props();
</script>

{#if user.isLoggedIn && user.did === did}
	<div class="fixed bottom-6 left-6 z-40 hidden lg:block">
		<Button href="/{handle}/edit" size="lg">
			<svg
				xmlns="http://www.w3.org/2000/svg"
				fill="none"
				viewBox="0 0 24 24"
				stroke-width="1.5"
				stroke="currentColor"
				aria-hidden="true"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10"
				/>
			</svg>
			Edit
		</Button>
	</div>
{/if}
