<script lang="ts">
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import { pushState, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { Button } from '@atmo-dev/kit';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { scrollY } from 'svelte/reactivity/window';
	import { user } from '#lib/atproto/index.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
	import Preview from './iterations/Preview.svelte';
	import Switcher from './iterations/Switcher.svelte';
	import { homeChoice, homeHref, readHome, type HomeState } from './iterations/home-state.ts';
	import { record } from './iterations/preview-choice.ts';
	import type { Choice } from '#lib/page-editor/design/catalog.ts';
	import type { LayoutId } from './iterations/SwitcherLayouts.ts';

	let {
		onpick,
		profile,
		actions
	}: {
		onpick?: (layout: LayoutId, choice: Choice) => Promise<void>;
		profile?: { name: string; description?: string; avatar?: string };
		actions?: Snippet<[LayoutId]>;
	} = $props();
	const origin = (PUBLIC_DOMAIN || 'https://atmo.page').replace(/\/$/, '');
	// The address is where the page starts; the picker's own changes go into it without a load.
	// Raw: choices are replaced whole, and handed on as plain objects (structuredClone, indexOf).
	let home = $state.raw(
		untrack(() => {
			const initial = readHome(page.url.searchParams);
			if (onpick && !initial.chosen) initial.layout = 'blank';
			return initial;
		})
	);
	const first = untrack(() => !home.chosen);
	const landing = $derived(!onpick && first && home.path === '/');
	let introHeight = $state(0);
	// Let the example stand on its own until the visitor scrolls past the headline.
	const browsing = $derived(!landing || (scrollY.current ?? 0) > introHeight / 2);
	function seeTemplate(behavior: ScrollBehavior = 'instant') {
		scrollTo({ top: landing ? introHeight : 0, behavior });
	}
	onMount(() => {
		if (onpick) return;
		const back = () => (home = readHome(new URL(location.href).searchParams));
		addEventListener('popstate', back);
		return () => removeEventListener('popstate', back);
	});
	function go(next: Omit<HomeState, 'chosen'>, push = false) {
		home = { ...next, chosen: true };
		if (onpick) return;
		const href = homeHref(location, next);
		if (push) pushState(href, {});
		else replaceState(href, {});
	}

	const dark = new MediaQuery('prefers-color-scheme: dark', false);
	const choice = $derived<Choice>({
		...homeChoice(home),
		scheme: dark.current ? 'dark' : 'light'
	});
	// Colors looked at in the wheel, before they are picked.
	let tried = $state.raw<Choice>();
	const shown = $derived(tried ?? choice);
	const actor = $derived(user.profile?.handle ?? user.did);

	// The starters' own "Try the editor" links start this starter, here as in the dock.
	let dock: Switcher;
	function trial(event: MouseEvent) {
		if (event.defaultPrevented || event.button > 1) return;
		const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement);
		if (
			onpick &&
			link &&
			link.origin === location.origin &&
			link.pathname === location.pathname &&
			new URL(link.href).searchParams.has('layout')
		) {
			event.preventDefault();
			go({ ...home, path: readHome(new URL(link.href).searchParams).path });
			scrollTo({ top: 0, behavior: 'instant' });
			return;
		}
		if (
			!link ||
			!/^https:\/\/atmo\.page\/edit\/try$|^\/edit\/try$/.test(link.getAttribute('href') ?? '')
		)
			return;
		if (link.origin !== location.origin && link.origin !== 'https://atmo.page') return;
		event.preventDefault();
		void dock.edit();
	}
	function arrange(layout: LayoutId) {
		tried = undefined;
		go({ layout, picked: home.picked, path: '/' });
		seeTemplate();
	}
</script>

<svelte:head>
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="atmo.page" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
</svelte:head>

{#if landing}
	<header class="intro atmo-theme zinc light" bind:offsetHeight={introHeight} data-dock-through>
		<div class="brand"><img src="/atmo/favicon.svg" alt="" width="26" height="26" />atmo.page</div>
		<h1>Make a website that feels like you.</h1>
		<p>Pick a template, add your photos and links, and publish for free.</p>
		<Button
			class="rounded-full"
			size="lg"
			href="#templates"
			onclick={(event) => {
				event.preventDefault();
				dock.showTemplates();
				if (event.detail === 0) event.currentTarget.blur();
				seeTemplate(matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
			}}
		>
			Choose a template <span aria-hidden="true">↓</span>
		</Button>
	</header>
	<div id="templates"></div>
{:else}
	<h1 class="sr-only">atmo.page: make a website that feels like you</h1>
{/if}
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
	onclick={trial}
	onauxclick={trial}
	class="example"
	style:--intro-bottom={landing && introHeight
		? `${Math.max(0, introHeight - (scrollY.current ?? 0))}px`
		: undefined}
>
	{#key `${home.layout}${home.path}`}
		<Preview
			layout={home.layout}
			choice={shown}
			{profile}
			path={home.path}
			href={(path) => homeHref(page.url, { ...home, path })}
			meta={{
				title: 'atmo.page · Make a website that feels like you',
				description:
					'Build a free personal website with your own art, photos and links. Add live cards for posts and film reviews from across the Atmosphere.',
				canonical: `${origin}/`,
				openGraphImage: `${origin}/atmo/og-home.png`
			}}
		/>
	{/key}
</div>

<nav class="account atmo-theme zinc light" aria-label="Account" data-dock-through>
	{#if actions}{@render actions(home.layout)}
	{:else if user.isLoggedIn && actor}
		<Button size="sm" class="rounded-full" href="/{actor}/edit">Edit your website</Button>
	{:else}
		<Button
			size="sm"
			variant="secondary"
			class={['rounded-full', user.pending && 'invisible']}
			onclick={() => {
				dock.dismiss();
				atProtoLoginModalState.show();
			}}
		>
			Sign in
		</Button>
	{/if}
</nav>

<Switcher
	bind:this={dock}
	visible={browsing}
	{onpick}
	layout={home.layout}
	choice={shown}
	initial={first ? 'layout' : undefined}
	resolve={(layout) => homeChoice({ layout, picked: home.picked })}
	onlayout={arrange}
	onchoice={(next) => {
		tried = undefined;
		go({ ...home, picked: record(home.layout, home.picked, next) });
	}}
	ontry={(next) => (tried = next)}
/>

<style>
	.example {
		display: contents;
	}
	/* A desktop side profile is fixed to the viewport. Keep it below the visible part
	   of the hero, not below the hero's original height after scrolling. */
	.example :global([data-layout='grid'] [data-atmo-site] > :has(> div > .profile-name)) {
		top: var(--intro-bottom, auto);
	}
	.intro {
		position: relative;
		padding: clamp(68px, 10svh, 112px) 20px clamp(32px, 6svh, 76px);
		text-align: center;
		font-family: system-ui, sans-serif;
		background: white;
		color: #18181b;
		border-bottom: 1px solid #18181b1a;
	}
	.brand {
		position: absolute;
		top: max(14px, env(safe-area-inset-top));
		left: 18px;
		display: flex;
		gap: 8px;
		align-items: center;
		font-size: 20px;
		font-weight: 750;
		letter-spacing: -0.05em;
	}
	.intro h1 {
		margin: 0 auto;
		max-width: 16em;
		text-wrap: balance;
		font-size: clamp(36px, 5.2vw, 78px);
		font-weight: 760;
		letter-spacing: -0.045em;
		line-height: 1.02;
	}
	.intro p {
		margin: 16px auto 22px;
		text-wrap: balance;
		color: #52525b;
		font-size: clamp(16px, 1.35vw, 20px);
		line-height: 1.4;
	}
	@media (prefers-color-scheme: dark) {
		.intro {
			background: #18181b;
			color: #fafafa;
			border-color: #ffffff26;
		}
		.intro p {
			color: #d4d4d8;
		}
	}
	.account {
		position: fixed;
		z-index: 41;
		top: max(12px, env(safe-area-inset-top));
		right: 12px;
		filter: drop-shadow(0 1px 2px #09090b1f) drop-shadow(0 4px 10px #09090b1f);
	}
</style>
