<script lang="ts">
	import { innerWidth } from 'svelte/reactivity/window';
	import type { Did, Handle } from '@atcute/lexicons';
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import { trialEnabled } from '#lib/page-editor/trial-enabled.ts';
	import { safeHref } from '#lib/page/safe.ts';
	import ImageViewerProvider from '#lib/components/image-viewer/ImageViewerProvider.svelte';
	import QRModalProvider from '#lib/components/qr/QRModalProvider.svelte';
	import type { WebsiteData } from '#lib/types.ts';
	import { setDidContext, setHandleContext, setIsMobile } from '#lib/website/data/context.ts';
	import ContextProvider from '#lib/website/view/ContextProvider.svelte';
	import EmptyState from '#lib/website/view/EmptyState.svelte';
	import Head from '#lib/website/view/Head.svelte';
	import MadeWithBlento from '#lib/website/view/MadeWithBlento.svelte';
	import Profile from '#lib/website/view/Profile.svelte';
	import type { AtmoView } from '#lib/page/types.ts';
	import { headerSlots } from '#lib/page/header.ts';
	import { avatarHref } from '../profile-link.ts';
	import { setCoverLinks } from '#lib/page-blocks/story/cover-links.ts';
	import EditButton from './EditButton.svelte';
	import Navigation from './Navigation.svelte';
	import Header from './Header.svelte';
	import Section from './Section.svelte';
	import SectionFrame from './SectionFrame.svelte';
	import StickerLayer from './StickerLayer.svelte';

	let { view, data }: { view: AtmoView; data: WebsiteData } = $props();
	// Every link inside the site is a full page load (`data-sveltekit-reload` below): each page
	// is then served whole, from the page cache and later from the store, and never rendered
	// again as client-side data (planning/page-cache.md §7.5).

	let isMobile = $derived((innerWidth.current ?? 1000) < 1024);
	setIsMobile(() => isMobile);
	// svelte-ignore state_referenced_locally
	setDidContext(view.did as Did);
	// svelte-ignore state_referenced_locally
	setHandleContext(view.handle as Handle);

	setCoverLinks((id) =>
		view.covers && Object.hasOwn(view.covers, id) ? view.covers[id] : undefined
	);
	const profileNode = $derived(view.sections.find((n) => n.type === 'profile'));
	const layout = $derived(view.header?.layout);
	const slots = $derived(
		headerSlots(view.header, profileNode?.position ?? 'none', view.navigation.length)
	);
	const side = $derived(slots.side);
	const solo = $derived(view.sections.filter((n) => n.type !== 'profile').length === 1);
	const intro = $derived(view.sections.find((n) => n.type !== 'profile'));
	const narrowIntro = $derived(
		intro?.type === 'flow' && !intro.sectionKind && !intro.horizontal && intro.width === 'narrow'
	);
	// Keep the top profile in the same column as a narrow page's content.
	const narrow = $derived(
		(!layout || layout === 'center' || slots.topProfile) &&
			view.sections.some((n) => n.type === 'profile' && n.position === 'top') &&
			view.sections.some((n) => n.type === 'flow') &&
			view.sections.every((n) => n.type === 'profile' || n.width === 'narrow')
	);
	// The avatar: the site's own address, as on blento.app (`profile-link.ts`).
	const avatar = $derived(avatarHref(view.base, data.publication?.url));
	// `?v=`: the page's last edit, when it has one.
	const image = $derived(
		view.openGraphImage ??
			view.shareImage ??
			`${PUBLIC_DOMAIN}/${view.did}/og-new.png${data.updatedAt ? `?v=${data.updatedAt}` : ''}`
	);

	// The theme's variables. The server writes them into the page as a <style> that the CSP allows
	// by its hash (hooks.server.ts); in the browser a constructed stylesheet takes over, so client
	// navigation never inserts an inline style.
	$effect(() => {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(view.theme.css);
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
		document.querySelector('style[data-atmo-theme]')?.remove();
		return () => {
			document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
		};
	});
</script>

<Head
	favicon={view.icon ?? null}
	title={view.title}
	{image}
	description={view.description}
	url={view.canonical}
	palette={false}
/>

{#key view.did}
	<ContextProvider {data}>
		<QRModalProvider />
		<ImageViewerProvider />
		<div
			class={[
				layout === 'rail'
					? '@container/wrapper relative w-full overflow-x-clip'
					: '@container/wrapper relative w-full overflow-x-hidden',
				view.stickers?.length && 'isolate min-h-screen',
				view.theme.scheme,
				view.theme.scheme &&
					'bg-base-100 text-base-950 dark:bg-base-900 dark:text-base-50 min-h-screen'
			]}
			style:color-scheme={view.theme.scheme}
			{...view.theme.attributes}
			data-atmo-site={view.migrated ? 'stored' : 'converted'}
			data-sveltekit-reload
			data-header-fade={view.header?.fade}
		>
			{#snippet identity()}
				<Profile
					{data}
					hidePicture={profileNode?.hidePicture}
					header={layout}
					href={safeHref(avatar)}
					imageFrame={profileNode?.imageFrame}
				/>
			{/snippet}
			{#snippet independentProfile()}
				{@const style = slots.profileLayout}
				<Header layout={style} profileOnly>
					{#snippet profile()}
						<Profile
							{data}
							hidePicture={profileNode?.hidePicture}
							header={style === 'bar' ? 'classic' : style}
							href={safeHref(avatar)}
							imageFrame={profileNode?.imageFrame}
						/>
					{/snippet}
				</Header>
			{/snippet}
			{#snippet masthead()}
				{#if layout}
					<Header
						{layout}
						items={view.navigation}
						profile={view.header?.separate ? undefined : identity}
						overlay={!side &&
							!slots.topProfile &&
							intro?.type === 'flow' &&
							intro.sectionKind === 'hero'}
					>
						{#snippet links()}<Navigation {view} />{/snippet}
					</Header>
				{/if}
			{/snippet}
			{#if layout && !slots.rail}
				{@render masthead()}
			{:else if !layout && view.navigation.length && !side}
				<Navigation {view} />
			{/if}
			{#if !layout && side && profileNode}
				<Profile
					{data}
					href={avatar}
					hidePicture={profileNode.hidePicture}
					imageFrame={profileNode.imageFrame}
				/>
			{/if}

			<div
				class={[
					'mx-auto max-w-lg',
					side
						? '@5xl/wrapper:grid @5xl/wrapper:max-w-7xl @5xl/wrapper:grid-cols-4'
						: narrow
							? '@5xl/wrapper:max-w-xl'
							: '@5xl/wrapper:max-w-4xl'
				]}
			>
				{#if layout && side}
					<div
						class={[
							'min-w-0 @5xl/wrapper:sticky @5xl/wrapper:top-0 @5xl/wrapper:self-start',
							slots.sideProfile && '@5xl/wrapper:max-h-dvh @5xl/wrapper:overflow-y-auto'
						]}
					>
						{#if slots.rail}{@render masthead()}{/if}
						{#if slots.sideProfile}{@render independentProfile()}{/if}
					</div>
				{:else}<div></div>{/if}
				<div class="@5xl/wrapper:col-start-2 @5xl/wrapper:-col-end-1">
					{#if !layout && view.navigation.length && side}
						<Navigation {view} />
					{/if}
					{#if layout && slots.topProfile}
						<div class={narrowIntro ? 'mx-auto max-w-xl' : undefined}>
							{@render independentProfile()}
						</div>
					{/if}
					{#if view.empty}
						<div class="@container/grid relative px-2 py-8 lg:px-8">
							<EmptyState {data} />
						</div>
					{:else}
						{#each view.sections as node (node.id)}
							{#if node.type === 'profile'}
								{#if !layout && node.position !== 'side'}
									<div class={narrowIntro ? 'mx-auto max-w-xl' : undefined}>
										<Profile
											{data}
											href={avatar}
											hidePicture={node.hidePicture}
											imageFrame={node.imageFrame}
										/>
									</div>
								{/if}
							{:else}
								<SectionFrame
									look={node.frame}
									photo={view.sectionPhotos?.find((p) => p.target === node.id)}
									side={!!side}
								>
									<Section {node} {isMobile} {solo} />
								</SectionFrame>
							{/if}
						{/each}
					{/if}
					<!-- At the end of the page, under the cards, whatever the profile's place. -->
					<MadeWithBlento
						class="block pb-8 text-center"
						layoutHref={trialEnabled && view.layoutCode && !view.empty
							? safeHref(
									`${PUBLIC_DOMAIN || 'https://atmo.page'}/edit/try#layout=${view.layoutCode}`
								)
							: undefined}
					/>
				</div>
			</div>

			{#if view.stickers?.length}<StickerLayer stickers={view.stickers} phone={isMobile} />{/if}
			<EditButton
				{view}
				publication={data.publication?.url}
				avatar={data.publication?.icon ?? data.profile?.avatar}
			/>
		</div>
	</ContextProvider>
{/key}
