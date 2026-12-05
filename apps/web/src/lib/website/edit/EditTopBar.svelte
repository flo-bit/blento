<script lang="ts">
	import { dev } from '$app/env';
	import { AccountMenu, Button, Icon, IconButton } from '@atmo-dev/kit';
	import Settings from '@sketchyicons/svelte/icons/settings';
	import Smartphone from '@sketchyicons/svelte/icons/smartphone';
	import { logout, user } from '#lib/atproto/index.ts';
	import Toggle from '#lib/components/ui/Toggle.svelte';
	import { toast } from '#lib/components/ui/toast.ts';
	import { getImage } from '#lib/helpers/images.ts';
	import { getName } from '#lib/helpers/website.ts';
	import type { WebsiteData } from '#lib/types.ts';
	import { settingsOverlayState } from '../settings/SettingsOverlay.svelte';

	let {
		data,
		showingMobileView = $bindable(),
		isSaving = $bindable(),
		hasUnsavedChanges,
		save
	}: {
		data: WebsiteData;
		showingMobileView: boolean;
		isSaving: boolean;
		hasUnsavedChanges: boolean;
		save: () => Promise<void>;
	} = $props();

	let avatarUrl = $derived(getImage(data.publication, data.did, 'icon') ?? data.profile.avatar);
	let name = $derived(getName(data) || data.handle);
	let handle = $derived(data.handle && data.handle !== 'handle.invalid' ? data.handle : undefined);
	// The published page this editor belongs to.
	let siteHref = $derived.by(() => {
		const page =
			data.page && data.page !== 'blento.self' ? `/p/${data.page.replace('blento.', '')}` : '';
		return `/${handle ?? data.did}${page}`;
	});

	async function signOut() {
		try {
			await logout();
		} catch {
			toast.error('Could not sign out. Please try again.');
		}
	}
</script>

{#if dev || (user.isLoggedIn && user.profile?.did === data.did)}
	<header
		class="border-base-200 dark:border-base-800 bg-base-50 dark:bg-base-950 fixed inset-x-0 top-0 z-40 flex h-13 items-center justify-between gap-2 border-b px-2 sm:px-3"
	>
		<div class="flex min-w-0 items-center gap-1.5">
			<AccountMenu {name} {handle} avatar={avatarUrl} profileHref={siteHref} onsignout={signOut} />
			<span class="text-base-950 dark:text-base-50 truncate text-sm font-medium" title={name}>
				{name}
			</span>
		</div>
		<div class="flex items-center gap-1">
			<Toggle
				class="hidden lg:inline-flex"
				bind:pressed={showingMobileView}
				aria-label="Toggle mobile preview"
				title="Preview on a phone"
			>
				<Icon img={Smartphone} size={18} />
			</Toggle>
			<IconButton label="Open settings" onclick={() => settingsOverlayState.show()}>
				<Icon img={Settings} size={18} />
			</IconButton>
			<Button
				size="sm"
				class="ml-1 min-w-16"
				loading={isSaving}
				disabled={isSaving || !hasUnsavedChanges}
				onclick={() => void save()}
			>
				{isSaving ? 'Saving…' : 'Save'}
			</Button>
		</div>
	</header>
{/if}
