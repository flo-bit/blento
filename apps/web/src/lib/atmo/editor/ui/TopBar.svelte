<script lang="ts">
	/**
	 * The page.atmo editor's bar: the account, the pages, the phone preview, the look, settings and
	 * save.
	 * After a save, a link to the published page. The legacy editor keeps its own (`EditTopBar`).
	 */
	import { dev } from '$app/env';
	import { AccountMenu, Button, Icon, IconButton } from '@atmo-dev/kit';
	import Palette from '@sketchyicons/svelte/icons/palette';
	import Settings from '@sketchyicons/svelte/icons/settings';
	import Smartphone from '@sketchyicons/svelte/icons/smartphone';
	import { logout, user } from '#lib/atproto/index.ts';
	import Toggle from '#lib/components/ui/Toggle.svelte';
	import { toast } from '#lib/components/ui/toast.ts';
	import { getImage } from '#lib/helpers/images.ts';
	import { getName } from '#lib/helpers/website.ts';
	import type { WebsiteData } from '#lib/types.ts';
	import { settingsOverlayState } from '#lib/website/settings/SettingsOverlay.svelte';
	import ExternalLink from '@sketchyicons/svelte/icons/external-link';
	import type { Snippet } from 'svelte';

	let {
		data,
		showingMobileView = $bindable(),
		isSaving,
		hasUnsavedChanges,
		save,
		pages,
		liveUrl,
		lookOpen = $bindable(false)
	}: {
		data: WebsiteData;
		showingMobileView: boolean;
		isSaving: boolean;
		hasUnsavedChanges: boolean;
		save: () => Promise<void>;
		/** The page switcher (multipage editor), after the site name. */
		pages?: Snippet;
		/** Where the saved page is published; shown once it is saved. */
		liveUrl?: string;
		/** The site's look, beside the page. */
		lookOpen?: boolean;
	} = $props();

	let avatarUrl = $derived(getImage(data.publication, data.did, 'icon') ?? data.profile.avatar);
	let name = $derived(getName(data) || data.handle);
	let handle = $derived(data.handle && data.handle !== 'handle.invalid' ? data.handle : undefined);
	let siteHref = $derived(`/p/${handle ?? data.did}`);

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
			<span
				class="text-base-950 dark:text-base-50 hidden truncate text-sm font-medium md:inline"
				title={name}
			>
				{name}
			</span>
			{@render pages?.()}
		</div>
		<div class="flex shrink-0 items-center justify-end gap-1">
			{#if liveUrl && !hasUnsavedChanges && !isSaving}
				<a
					href={liveUrl}
					target="_blank"
					rel="noopener"
					class="text-base-600 hover:text-base-900 dark:text-base-400 dark:hover:text-base-50 mr-1 hidden items-center gap-1 text-sm sm:flex"
					data-atmo-saved
				>
					Saved
					<Icon img={ExternalLink} size={14} />
				</a>
			{/if}
			<Toggle
				class="hidden lg:inline-flex"
				bind:pressed={showingMobileView}
				aria-label="Toggle mobile preview"
				title="Preview on a phone"
			>
				<Icon img={Smartphone} size={18} />
			</Toggle>
			<Toggle bind:pressed={lookOpen} aria-label="Look" title="Look">
				<Icon img={Palette} size={18} />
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
