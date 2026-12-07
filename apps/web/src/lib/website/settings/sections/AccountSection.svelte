<script lang="ts">
	import { deleteRecord, listRecords } from '#lib/atproto/methods.ts';
	import { user, logout } from '#lib/atproto/index.ts';
	import { Button, Subheading } from '@atmo-dev/kit';
	import Alert from '#lib/components/ui/Alert.svelte';
	import { toast } from '#lib/components/ui/toast.ts';
	import type { Did } from '@atcute/lexicons';
	import { settingsOverlayState } from '../SettingsOverlay.svelte';
	import { deleteSiteData } from '../deleteSite.ts';

	let {
		atmo = false
	}: {
		/** The `page.atmo` write path is on for this account: its published site is deleted too. */
		atmo?: boolean;
	} = $props();

	let deleteConfirm = $state(false);
	let isDeleting = $state(false);
	let deleteError = $state('');

	async function deleteAllData() {
		if (!user.did) return;
		isDeleting = true;
		deleteError = '';

		try {
			const did = user.did as Did;
			await deleteSiteData({
				did,
				atmo,
				list: (collection) => listRecords({ did, collection, limit: 0 }),
				remove: (collection, rkey) => deleteRecord({ collection, rkey })
			});

			settingsOverlayState.hide();
			await logout();
		} catch (err: unknown) {
			deleteError = err instanceof Error ? err.message : String(err);
		} finally {
			isDeleting = false;
		}
	}
</script>

<Subheading level={3}>Account</Subheading>

<Button
	variant="secondary"
	class="mt-4"
	onclick={() => {
		settingsOverlayState.hide();
		void logout().catch(() => toast.error('Could not sign out. Please try again.'));
	}}
>
	Sign out
</Button>

<hr class="border-base-200 dark:border-base-800 my-8" />

<!-- `red` swaps the accent ramp for this block, as Kit's own error lines do. -->
<div class="red">
	<Subheading level={3}>Delete your site</Subheading>

	<p class="text-base-600 dark:text-base-400 mt-1 text-sm">
		Removes every Blento card, page, section and setting from your account. Your account itself and
		everything else in it stay.
	</p>

	{#if deleteError}
		<Alert class="mt-3">{deleteError}</Alert>
	{/if}

	{#if !deleteConfirm}
		<Button variant="secondary" class="mt-4" onclick={() => (deleteConfirm = true)}>
			Delete all my data
		</Button>
	{:else}
		<p class="text-base-950 dark:text-base-50 mt-4 text-sm font-medium">This cannot be undone.</p>
		<div class="mt-3 flex gap-2">
			<Button variant="ghost" onclick={() => (deleteConfirm = false)} disabled={isDeleting}>
				Cancel
			</Button>
			<Button onclick={deleteAllData} loading={isDeleting} disabled={isDeleting}>
				{isDeleting ? 'Deleting…' : 'Delete everything'}
			</Button>
		</div>
	{/if}
</div>
