<script lang="ts" module>
	import { page } from '$app/state';
	import { SITE } from './settings';

	export const atProtoLoginModalState = $state({
		open: false,
		show: () => {
			// A custom domain has no sign-in of its own.
			if (page.data?.customDomain) {
				window.location.assign(`${SITE || 'https://blento.app'}/login`);
				return;
			}
			atProtoLoginModalState.open = true;
		},
		hide: () => {
			atProtoLoginModalState.open = false;
		}
	});
</script>

<script lang="ts">
	import { LoginDialog, createActorSearch } from '@atmo-dev/kit';
	import { login, signup } from '.';
	import { BSKY_API_URL } from './settings';

	const searchActors = createActorSearch({ host: BSKY_API_URL });
</script>

<LoginDialog
	bind:open={atProtoLoginModalState.open}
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
