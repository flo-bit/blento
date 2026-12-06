<script lang="ts">
	import { LoginForm, createActorSearch } from '@atmo-dev/kit';
	import { login, signup } from '#lib/atproto/index.ts';
	import { BSKY_API_URL } from '#lib/atproto/settings.ts';

	let { data } = $props();

	const searchActors = createActorSearch({ host: BSKY_API_URL });
</script>

<svelte:head>
	<title>Log in · blento</title>
	<meta name="description" content="Log in to blento with your Atmosphere account." />
</svelte:head>

<main class="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-12">
	{#if data.signedOutByUpdate}
		<p class="text-base-600 dark:text-base-400 max-w-sm text-center text-sm" role="status">
			We updated how sign-in works. Please log in again.
		</p>
	{/if}
	<LoginForm
		class="w-full max-w-sm"
		{searchActors}
		persistRecentAccounts
		login={async (identifier) => {
			await login(identifier);
			return true;
		}}
		signup={async () => {
			await signup();
			return true;
		}}
	/>
</main>
