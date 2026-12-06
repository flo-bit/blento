<script lang="ts">
	import Profile from './Profile.svelte';
	import { getImage } from '#lib/helpers/images.ts';
	import {
		getDescription,
		getHideProfileSection,
		getProfilePosition,
		getName,
		getStyleTokens
	} from '#lib/helpers/website.ts';
	import { innerWidth } from 'svelte/reactivity/window';
	import { setDidContext, setHandleContext, setIsMobile } from '../data/context';
	import type { WebsiteData } from '#lib/types.ts';
	import ContextProvider from './ContextProvider.svelte';
	import { SectionComponents } from '#lib/sections/index.ts';
	import MadeWithBlento from './MadeWithBlento.svelte';
	import Head from './Head.svelte';
	import type { Did, Handle } from '@atcute/lexicons';
	import QRModalProvider from '#lib/components/qr/QRModalProvider.svelte';
	import ImageViewerProvider from '#lib/components/image-viewer/ImageViewerProvider.svelte';
	import EmptyState from './EmptyState.svelte';
	import { user } from '#lib/atproto/index.ts';
	import { PUBLIC_IS_SELFHOSTED, PUBLIC_DOMAIN, PUBLIC_HANDLE } from '$app/env/public';
	import { page } from '$app/state';
	import { dev } from '$app/env';
	import DevThemeSwitcher from './DevThemeSwitcher.svelte';

	let { data }: { data: WebsiteData } = $props();

	// Check if floating edit button will be visible (to hide MadeWithBlento)
	const isOwnPage = $derived(user.isLoggedIn && user.profile?.did === data.did);
	// The site at `/` of this deployment. PUBLIC_HANDLE may be a handle or a DID.
	const homeActor = PUBLIC_HANDLE || 'blento.app';
	const isBlento = $derived(
		!PUBLIC_IS_SELFHOSTED && (data.did === homeActor || data.handle === homeActor)
	);
	const isEditPage = $derived(page.url.pathname.endsWith('/edit'));
	const showLoginOnEditPage = $derived(isEditPage && !user.isLoggedIn);
	const showFloatingButton = $derived(
		(isOwnPage && !isEditPage) ||
			showLoginOnEditPage ||
			(isBlento && !user.isLoggedIn) ||
			(isBlento && user.isLoggedIn && user.profile?.did !== data.did)
	);
	let isMobile = $derived((innerWidth.current ?? 1000) < 1024);
	setIsMobile(() => isMobile);

	// svelte-ignore state_referenced_locally
	setDidContext(data.did as Did);
	// svelte-ignore state_referenced_locally
	setHandleContext(data.handle as Handle);

	const ogImageUrl = $derived.by(() => {
		const v = data.updatedAt ? `?v=${data.updatedAt}` : '';
		return `${PUBLIC_DOMAIN}/${data.did}/og-new.png${v}`;
	});

	let container: HTMLDivElement | undefined = $state();
</script>

<Head
	favicon={getImage(data.publication, data.did, 'icon') || data.profile.avatar}
	title={getName(data)}
	image={ogImageUrl}
	description={getDescription(data)}
	accentColor={data.publication?.preferences?.accentColor}
	baseColor={data.publication?.preferences?.baseColor}
	tokens={getStyleTokens(data)}
	url={page.data.canonicalUrl}
/>

<ContextProvider {data}>
	<QRModalProvider />
	<ImageViewerProvider />
	<div class="@container/wrapper relative w-full overflow-x-hidden">
		{#if !getHideProfileSection(data)}
			<Profile {data} />
		{/if}

		<div
			class={[
				'mx-auto max-w-lg',
				!getHideProfileSection(data) && getProfilePosition(data) === 'side'
					? '@5xl/wrapper:grid @5xl/wrapper:max-w-7xl @5xl/wrapper:grid-cols-4'
					: '@5xl/wrapper:max-w-4xl'
			]}
		>
			<div></div>
			<div class="@5xl/wrapper:col-start-2 @5xl/wrapper:-col-end-1">
				{#if data.cards.length === 0}
					<div bind:this={container} class="@container/grid relative px-2 py-8 lg:px-8">
						<EmptyState {data} />
					</div>
				{:else}
					{#each data.sections.toSorted((a, b) => a.index - b.index) as section (section.id)}
						{@const Section = SectionComponents[section.sectionType]}
						{#if Section}
							<Section
								{section}
								items={data.cards.filter((c) => c.sectionId === section.id)}
								{isMobile}
							/>
						{/if}
					{/each}
				{/if}
			</div>
		</div>

		<MadeWithBlento class="mx-auto block pb-8 text-center @5xl/wrapper:hidden" />
	</div>

	{#if dev}
		<DevThemeSwitcher />
	{/if}
</ContextProvider>
