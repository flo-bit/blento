<script lang="ts" module>
	import { page } from '$app/state';
	import { SITE } from './settings';
	import { cancelPublish } from '#lib/page-editor/publish-intent.ts';

	export const atProtoLoginModalState = $state({
		open: false,
		revision: undefined as string | undefined,
		show: (revision?: string) => {
			// A custom domain has no sign-in of its own.
			if (page.data?.customDomain) {
				window.location.assign(`${SITE || 'https://blento.app'}/login`);
				return;
			}
			atProtoLoginModalState.revision = revision;
			atProtoLoginModalState.open = true;
		},
		hide: () => {
			// Dismissing while the authorization URL is loading must also cancel adoption.
			if (atProtoLoginModalState.revision) cancelPublish();
			atProtoLoginModalState.revision = undefined;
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
	bind:open={
		() => atProtoLoginModalState.open,
		(value) => {
			if (!value) atProtoLoginModalState.hide();
		}
	}
	title={atProtoLoginModalState.revision ? 'Sign in to continue' : undefined}
	description={atProtoLoginModalState.revision
		? 'Review this draft with your Atmosphere account before publishing.'
		: undefined}
	{searchActors}
	persistRecentAccounts
	login={async (identifier) => {
		await login(identifier, atProtoLoginModalState.revision);
		return true;
	}}
	signup={async () => {
		await signup(atProtoLoginModalState.revision);
		return true;
	}}
/>
