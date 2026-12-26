<script lang="ts">
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import { goto, replaceState } from '$app/navigation';
	import { templateAccount, useTemplates } from './iterations/personal.svelte.ts';
	import { requestStarter } from './iterations/intent.ts';
	import { page } from '$app/state';
	import { Button } from '@atmo-dev/kit';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { count } from '#lib/product.ts';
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
		actions
	}: {
		onpick?: (layout: LayoutId, choice: Choice) => Promise<void>;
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
	const landing = $derived(!onpick && first);
	let introHeight = $state(0);
	// Let the example stand on its own until the visitor scrolls past the headline.
	const browsing = $derived(
		!landing || (introHeight > 0 && (scrollY.current ?? 0) > introHeight / 2)
	);
	function seeTemplate(behavior: 'instant' | 'smooth' = 'instant') {
		scrollTo({ top: landing ? introHeight : 0, behavior });
	}
	onMount(() => {
		if (onpick) return;
		count('home');
		const back = () => (home = readHome(new URL(location.href).searchParams));
		addEventListener('popstate', back);
		return () => removeEventListener('popstate', back);
	});
	function go(next: Omit<HomeState, 'chosen'>) {
		home = { ...next, chosen: true };
		if (onpick) return;
		replaceState(homeHref(location, next), {});
	}

	const dark = new MediaQuery('prefers-color-scheme: dark', false);
	const choice = $derived<Choice>({
		...homeChoice(home),
		scheme: dark.current ? 'dark' : 'light'
	});
	// Colors looked at in the wheel, before they are picked.
	let tried = $state.raw<Choice>();
	const shown = $derived(tried ?? choice);
	const account =
		useTemplates() ??
		templateAccount(() => {
			if (onpick || !user.did) return;
			const p = user.profile?.did === user.did ? user.profile : undefined;
			return {
				did: user.did,
				handle: p?.handle,
				name: p?.displayName,
				description: p?.description,
				avatar: p?.avatar,
				website: p?.website
			};
		});
	const actor = $derived(account.current?.handle ?? user.did);
	$effect(() => {
		void account.prepare(home.layout).catch(() => {});
	});
	async function start(layout: LayoutId, next: Choice) {
		if (!user.did || !actor) return;
		const clear = requestStarter(user.did, layout, next);
		try {
			await goto(
				homeHref({ pathname: `/${actor}/edit`, search: '' }, { layout, picked: home.picked })
			);
		} finally {
			clear();
		}
	}

	let dock: Switcher;
	function arrange(layout: LayoutId) {
		tried = undefined;
		go({ layout, picked: home.picked });
		// A pending selection may settle while the visitor scrolls back to the hero.
		if (browsing) seeTemplate();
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
				event.currentTarget.blur();
				dock.showTemplates();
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
<div
	class="example"
	style:--intro-bottom={landing && introHeight
		? `${Math.max(0, introHeight - (scrollY.current ?? 0))}px`
		: undefined}
>
	{#key home.layout}
		<Preview
			layout={home.layout}
			choice={shown}
			profile={account.current}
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

<nav
	class="account atmo-theme zinc light"
	class:showcase={!onpick}
	aria-label="Account"
	data-dock-through
>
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
	onpick={onpick ?? (user.did ? start : undefined)}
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
		padding: calc(clamp(68px, 9svh, 104px) + env(safe-area-inset-top)) 16px
			clamp(26px, 4.5svh, 64px);
		text-align: center;
		font-family: system-ui, sans-serif;
		background: white;
		color: #18181b;
		border-bottom: 1px solid #18181b1a;
	}
	.brand {
		position: absolute;
		top: max(16px, env(safe-area-inset-top));
		left: max(16px, env(safe-area-inset-left));
		display: flex;
		gap: 8px;
		align-items: center;
		font-size: 20px;
		font-weight: 700;
		letter-spacing: -0.025em;
	}
	.intro h1 {
		margin: 0 auto;
		max-width: 18em;
		text-wrap: balance;
		font-size: clamp(2rem, 9.7vw, 2.75rem);
		font-weight: 700;
		letter-spacing: -0.025em;
		line-height: 1.08;
	}
	@media (width >= 700px) {
		.intro h1 {
			font-size: clamp(2.75rem, 5.2vw, 4.75rem);
		}
	}
	.intro p {
		margin: 14px auto 20px;
		text-wrap: balance;
		color: #52525b;
		font-size: clamp(16px, 1.35vw, 20px);
		line-height: 1.4;
	}
	@media (orientation: landscape) and (height < 460px) {
		.intro h1 {
			font-size: clamp(1.75rem, 5vw, 2.5rem);
		}
		.intro p {
			margin: 10px auto 16px;
		}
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
	.account.showcase {
		top: max(10px, env(safe-area-inset-top));
		right: max(12px, env(safe-area-inset-right));
	}
	.account.showcase :global(:is(button, a)) {
		min-height: 42px;
	}
</style>
