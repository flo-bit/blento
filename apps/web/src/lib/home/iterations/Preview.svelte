<script lang="ts">
	import SectionFrame from '#lib/atmo/view/SectionFrame.svelte';
	import Section from '#lib/atmo/view/Section.svelte';
	import Header from '#lib/atmo/view/Header.svelte';
	import ImageViewerProvider from '#lib/components/image-viewer/ImageViewerProvider.svelte';
	import { bridgeCards } from '#lib/page/bridge/cards.ts';
	import { setPageHost } from '#lib/page/context.ts';
	import { pageSections } from '#lib/page/layout.ts';
	import { detectPlatform, platformsData } from '#lib/page/platforms.ts';
	import { createCardRegistry } from '#lib/page/registry.ts';
	import { setCoverLinks } from '#lib/page-blocks/story/cover-links.ts';
	import type { Choice } from '#lib/page-editor/design/catalog.ts';
	import type { WebsiteData } from '#lib/types.ts';
	import { setCanEdit, setDidContext, setHandleContext } from '#lib/website/data/context.ts';
	import { blentoPageHost } from '#lib/website/view/pageHost.ts';
	import Profile from '#lib/website/view/Profile.svelte';
	import { innerWidth } from 'svelte/reactivity/window';
	import { page } from '$app/state';
	import { canvasSections } from './CanvasDeck.ts';
	import { avatar, copy, did, photoUrl, SITE, siteOf, todo } from './preview-content.ts';
	import { postHref, withPosts } from './preview-blog.ts';
	import Blog from './preview-blog.svelte';
	import { withUpdates } from './preview-feed.ts';
	import { heightCss } from './preview-heights.ts';
	import { isPreviewLayout, previewSections } from './preview-layouts.ts';
	import { findProject, projectMenu } from './project-navigation.ts';
	import SiteFooter from './SiteFooter.svelte';
	import { simpleSections } from './preview-simple.ts';
	import './preview-palette.css';
	import './preview-blog.css';
	import './preview-carousel.css';
	import './preview-essay.css';
	import './preview-feed.css';
	import './preview-magazine.css';
	import './preview-mosaic.css';
	import { cadence, previewMotion } from './preview-motion.ts';
	import './preview-music.css';
	import { previewPlayer } from './preview-player.ts';
	import './preview-strip.css';
	import './preview-webspace.css';
	import './wobbly.css';
	import './compact-links.css';
	import { choiceTheme, PREVIEW_SITE, storedTheme } from './preview-theme.ts';
	import type { LayoutId } from './SwitcherLayouts.ts';

	// atmo.page as a page made with atmo.page: stored nodes, read and drawn by the published
	// renderer. Only the frame around its sections is ours. A theme brings colors, type and
	// suggested card looks; a layout brings cells and the profile's place.
	let { layout, choice, onedit }: { layout: LayoutId; choice: Choice; onedit?: () => void } =
		$props();

	// The server copy can already be on screen when the component hydrates.
	const id = $props.id();
	const firstPaint = typeof document === 'undefined' || !!document.getElementById(id);
	const handle = 'atmo.page';
	setDidContext(did);
	setHandleContext(handle);
	setCanEdit(() => false);
	setPageHost({
		...blentoPageHost(did, {}, () => false, handle),
		blobUrl: (_did, blob) => photoUrl(page.url.origin, blob.ref.$link)
	});

	// A page cannot hold an http link: on a local server its links go to the site itself.
	const origin = $derived(page.url.protocol === 'https:' ? page.url.origin : SITE);
	// Delegate native link activation (including Enter) after cards have handled gestures.
	// Only the trial address written by these recipes stands for a local copy.
	function trial(event: MouseEvent) {
		if (!onedit || event.defaultPrevented || event.button > 1) return;
		const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement);
		if (link?.href !== `${origin}/edit/try`) return;
		event.preventDefault();
		onedit();
	}

	const project = $derived(
		layout === 'carousel' ? findProject(page.url.searchParams.get('project')) : undefined
	);
	const menu = $derived(layout === 'carousel' ? projectMenu(page.url) : []);
	setCoverLinks((id) => {
		const link = !project && menu.find(({ cover }) => cover === id);
		return link ? { title: link.label, href: link.href } : undefined;
	});

	const theme = $derived(choiceTheme(choice));
	// Classic Blento is the published page without a header: its profile places itself. Layouts
	// that open with the name in their own content hide the profile, as a page with `none` does.
	const classic = $derived(layout === 'grid');
	const centered = $derived(layout === 'links' || layout === 'gallery');
	const sections = $derived.by(() => {
		const bridge = bridgeCards({
			did,
			todo,
			lookThemes: { site: storedTheme(choice) },
			platformHex: (key) => platformsData[key]?.hex,
			detectPlatform,
			view: () => import('#lib/atmo/view/Bridged.svelte')
		});
		const stored =
			project?.sections() ??
			(layout === 'canvas'
				? canvasSections(origin)
				: isPreviewLayout(layout)
					? previewSections(layout, origin)
					: simpleSections(layout, origin));
		const drawn = pageSections(stored as never, {
			cards: createCardRegistry(bridge.types),
			leaf: bridge.leaf,
			fallback: bridge.leaf
		});
		if (layout === 'feed') return withUpdates(drawn, stored);
		return layout === 'blog' ? withPosts(drawn, stored, (slug) => postHref(page.url, slug)) : drawn;
	});

	const heights = $derived(heightCss(sections, `[data-atmo-site='${PREVIEW_SITE}']`));

	// Cards switch to their wide cells at a 42rem grid; its inset grows at Tailwind's `lg`.
	let width = $state<number>();
	const isMobile = $derived(
		width !== undefined && width - ((innerWidth.current ?? 1000) >= 1024 ? 64 : 16) < 672
	);

	const data = $derived({
		page: 'blento.self',
		did,
		handle,
		cards: [],
		sections: [],
		publication: siteOf(layout),
		profile: { did, handle, avatar: classic ? page.url.origin + avatar : undefined },
		additionalData: {},
		updatedAt: 0
	} as unknown as WebsiteData);
</script>

<svelte:head>
	<!-- Catalog colors and integer RGB only. In the markup, so the first paint is themed. -->
	{@html `<style data-home-preview>${theme.css}\n${heights}</style>`}
</svelte:head>

<ImageViewerProvider />
<div
	onclick={trial}
	onauxclick={trial}
	class={['preview @container/wrapper', theme.scheme]}
	style:color-scheme={theme.scheme}
	{...theme.attributes}
	{id}
	{@attach (root) => previewMotion(root, firstPaint)}
	{@attach layout === 'music' ? previewPlayer : undefined}
	data-atmo-site={PREVIEW_SITE}
	data-layout-preview={layout}
	data-home-theme={choice.design.name}
>
	{#if layout === 'canvas'}
		<h1 class="sr-only">{copy.name}</h1>
		{#each sections as node (node.id)}
			{#if node.type !== 'profile'}
				<SectionFrame look={node.frame}><Section {node} {isMobile} /></SectionFrame>
			{/if}
		{/each}
	{:else}
		{@const opening = cadence(layout, choice.design.name)}
		<div
			class="page"
			class:first-paint={firstPaint}
			style:--opening-time={firstPaint ? `${opening.duration}ms` : undefined}
			style:--opening-ease={firstPaint ? opening.easing : undefined}
			style:--opening-rise={firstPaint ? `${opening.rise}px` : undefined}
		>
			{#if layout === 'carousel'}
				<Header layout="bar" items={menu}>
					{#snippet links()}
						<nav aria-label="Pages">
							{#each menu as item (item.href)}
								<a href={item.href} aria-current={item.slug === project?.slug ? 'page' : undefined}>
									{item.label}
								</a>
							{/each}
						</nav>
					{/snippet}
				</Header>
			{:else if classic || centered}
				<div class="identity">
					{#if classic}
						<Profile {data} href="/" />
					{:else}
						<Header layout="center" profileOnly>
							{#snippet profile()}
								<Profile {data} header="center" href="/" />
							{/snippet}
						</Header>
					{/if}
				</div>
			{/if}
			{#snippet content()}
				<div class="sections" bind:clientWidth={width}>
					{#each sections as node (node.id)}
						{#if node.type !== 'profile'}
							<SectionFrame look={node.frame} side={classic}>
								<Section {node} {isMobile} />
							</SectionFrame>
						{/if}
					{/each}
				</div>
			{/snippet}
			{#if layout === 'blog'}<Blog>{@render content()}</Blog>{:else}{@render content()}{/if}
		</div>
	{/if}
	<SiteFooter canvas={layout === 'canvas'} />
</div>

<style>
	.preview {
		width: 100%;
		min-height: 100dvh;
		/* Room for the fixed controls below the last section, on the page's own paper. */
		padding-bottom: calc(5rem + env(safe-area-inset-bottom));
		overflow-x: clip;
		background-color: var(--theme-page-bg);
		color: var(--theme-text);
	}
	/* One screen that moves within itself, under the controls too. */
	.preview[data-layout-preview='canvas'] {
		height: 100dvh;
		padding-bottom: 0;
		overflow: hidden;
	}
	.page {
		max-width: 34rem;
		margin-inline: auto;
	}
	/* Explicitly withdraw the properties on focus or live reduced motion. The
	   initial transition-property (all) would let in-flight transitions finish. */
	.first-paint {
		transition: none;
	}
	/* Begin with the markup, not after hydration. Without JS or starting-style support
	   the page simply paints in its final position. */
	@media (scripting: enabled) and (prefers-reduced-motion: no-preference) {
		.first-paint:not(:focus-within) {
			transition:
				opacity var(--opening-time) ease-out,
				translate var(--opening-time) var(--opening-ease);
			@starting-style {
				opacity: 0.72;
				translate: 0 var(--opening-rise);
			}
		}
	}
	.sections {
		min-width: 0;
	}
	/* The editor has no way to leave the picture out yet (preview-gaps.md): the name is the mark. */
	.preview:not([data-layout-preview='grid']) .identity :global(a:has(> .profile-avatar)) {
		display: none;
	}
	/* Blento's picture, at the size the editor shows it. */
	.identity :global(.profile-avatar) {
		width: 7rem;
		height: 7rem;
	}
	/* Paragraph margins are the spacing; the line breaks between them would double it. */
	.identity :global(.profile-description) {
		white-space: normal;
	}
	.identity :global(.profile-description p) {
		margin-block: 0 0.75em;
	}
	@container wrapper (width >= 44rem) {
		.page {
			max-width: 60rem;
		}
	}
	@container wrapper (width >= 64rem) {
		/* The published page's own measure: a quarter for the profile, the rest for cards. */
		[data-layout-preview='grid'] .page {
			display: grid;
			grid-template-columns: repeat(4, minmax(0, 1fr));
			max-width: 80rem;
		}
		[data-layout-preview='grid'] .sections {
			grid-column: 2 / -1;
		}
	}
	/* Studio's cells are small on a tablet: a wide typeface keeps its two lines in them. */
	@container grid (42rem <= width < 60rem) {
		[data-layout-preview='mosaic'] :global([data-treatment='auto'] .text-card) {
			padding-block: 0;
			font-size: 0.9rem;
		}
		[data-layout-preview='mosaic'] :global([data-treatment='auto'] .copy p) {
			line-height: 1.25;
		}
	}
	/* Beside the cards a quarter of a small laptop is narrow: less margin, so the name stays whole. */
	@container wrapper (64rem <= width < 80rem) {
		[data-layout-preview='grid'] .identity > :global(div) {
			padding-inline: 1.5rem 1rem;
		}
	}
</style>
