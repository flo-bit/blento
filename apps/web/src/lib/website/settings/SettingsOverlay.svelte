<script lang="ts" module>
	export const settingsOverlayState = $state({
		visible: false,
		activeSection: 'page' as string,
		show: () => (settingsOverlayState.visible = true),
		hide: () => (settingsOverlayState.visible = false)
	});
</script>

<script lang="ts">
	import { Icon, IconButton, Tabs } from '@atmo-dev/kit';
	import X from '@sketchyicons/svelte/icons/x';
	import type { WebsiteData } from '#lib/types.ts';
	import PageSection from './sections/PageSection.svelte';
	import LayoutSection from './sections/LayoutSection.svelte';
	import CustomDomainSection from './sections/CustomDomainSection.svelte';
	import SubdomainSection from './sections/SubdomainSection.svelte';
	import { subdomainsEnabled } from '#lib/subdomains/host.ts';
	import AccountSection from './sections/AccountSection.svelte';
	import AnalyticsSection from './sections/AnalyticsSection.svelte';

	let {
		data = $bindable(),
		hide = [],
		atmo = false,
		atmoEditor = false
	}: {
		data: WebsiteData;
		/** The `page.atmo` write path is on for this account. */
		atmo?: boolean;
		/**
		 * The page.atmo editor: the address goes into `data.publication.url`, which the editor stores
		 * as `page.atmo.site` `canonicalUrl` with the next save. Custom domains are bound through the
		 * legacy page record, so that part is left out here.
		 */
		atmoEditor?: boolean;
		/** Tabs to leave out (the page.atmo editor has no stored layout mode). */
		hide?: string[];
	} = $props();

	$effect(() => {
		if (settingsOverlayState.visible) {
			document.body.style.overflow = 'hidden';
			return () => {
				document.body.style.overflow = '';
			};
		}
	});

	const tabs = $derived(
		[
			{ value: 'page', label: 'Page' },
			{ value: 'layout', label: 'Layout' },
			{ value: 'domain', label: subdomainsEnabled() ? 'Domain' : 'Custom domain' },
			{ value: 'analytics', label: 'Analytics' },
			{ value: 'account', label: 'Account' }
		].filter(
			(tab) =>
				!hide.includes(tab.value) &&
				// Without free subdomains the page.atmo editor has nothing to show under Domain.
				!(tab.value === 'domain' && atmoEditor && !subdomainsEnabled())
		)
	);
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape' && settingsOverlayState.visible) settingsOverlayState.hide();
	}}
/>

{#if settingsOverlayState.visible}
	<div
		role="dialog"
		aria-modal="true"
		aria-labelledby="settings-title"
		class="bg-base-50 dark:bg-base-950 fixed inset-0 z-100 overflow-y-auto"
	>
		<div class="mx-auto max-w-xl px-4 py-6 sm:py-10">
			<div class="mb-6 flex items-center justify-between gap-4">
				<h2 id="settings-title" class="text-base-950 dark:text-base-50 text-xl font-medium">
					Settings
				</h2>
				<IconButton label="Close settings" onclick={() => settingsOverlayState.hide()}>
					<Icon img={X} size={19} />
				</IconButton>
			</div>

			<Tabs items={tabs} bind:value={settingsOverlayState.activeSection} label="Settings">
				{#snippet children(section)}
					{#if section === 'page'}
						<PageSection bind:data colors={!atmoEditor} />
					{:else if section === 'layout'}
						<LayoutSection bind:data />
					{:else if section === 'domain'}
						{#if subdomainsEnabled()}
							<SubdomainSection bind:data {atmoEditor} />
						{/if}
						{#if !atmoEditor}
							<CustomDomainSection bind:data />
						{/if}
					{:else if section === 'analytics'}
						<AnalyticsSection />
					{:else if section === 'account'}
						<AccountSection {atmo} />
					{/if}
				{/snippet}
			</Tabs>
		</div>
	</div>
{/if}
