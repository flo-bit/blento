<script lang="ts">
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import { user } from '#lib/atproto/index.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import Head from '#lib/website/view/Head.svelte';
	import Art from './Art.svelte';
	import HeroCards from './HeroCards.svelte';
	import Examples from './Examples.svelte';
	import Start from './Start.svelte';
	import experiments from './art/experiments.svg';

	const origin = (PUBLIC_DOMAIN || 'https://atmo.page').replace(/\/$/, '');
	const url = `${origin}/`;
	const heading = 'font-hand text-base-950 dark:text-base-50 font-bold text-balance';
	const link =
		'hover:text-base-950 dark:hover:text-base-50 decoration-accent-400 underline-offset-4 hover:underline';
</script>

<Head
	favicon={null}
	title="atmo.page · Your own website, the fun way"
	description="Make your own website out of cards. It keeps itself up to date, and it's saved in your own Atmosphere account."
	{url}
	image="{origin}/atmo/og-home.png"
	accentColor="pink"
	baseColor="stone"
/>

<svelte:head>
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="atmo.page" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="atmo.page: Your own website, the fun way." />
</svelte:head>

<div class="bg-base-100 dark:bg-base-900 text-base-950 dark:text-base-50 min-h-dvh">
	<header class="flex items-center justify-end px-5 py-4 sm:px-8">
		<div class="flex items-center gap-1">
			<ThemeToggle />
			<!-- Hidden, not removed, once signed in: the header keeps its layout. -->
			<button
				type="button"
				class={[
					'hover:bg-base-200 dark:hover:bg-base-800 cursor-pointer rounded-xl px-3 py-2 text-sm font-medium',
					(user.isLoggedIn || user.pending) && 'invisible'
				]}
				aria-hidden={user.isLoggedIn || user.pending}
				tabindex={user.isLoggedIn || user.pending ? -1 : undefined}
				onclick={() => atProtoLoginModalState.show()}
			>
				Sign in
			</button>
		</div>
	</header>

	<main class="px-5 sm:px-8">
		<section
			class="hero mx-auto grid max-w-7xl grid-cols-2 items-center gap-x-6 pt-2 pb-24 sm:pb-32 lg:grid-cols-[1fr_minmax(0,40rem)_1fr] lg:pt-10"
		>
			<div class="side side-left flex flex-col items-center lg:items-start lg:gap-10">
				<HeroCards side="left" />
			</div>
			<div
				class="col-span-2 row-start-2 flex flex-col items-center pt-10 text-center lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:py-16"
			>
				<p class="font-hand mb-5 text-xl font-bold sm:text-2xl">
					atmo<span class="text-accent-600 dark:text-accent-400">.page</span>
				</p>
				<h1 class="{heading} text-4xl leading-tight sm:text-6xl">
					Your own website,
					<span class="text-accent-600 dark:text-accent-400 whitespace-nowrap">the fun way.</span>
				</h1>
				<p class="text-base-700 dark:text-base-300 mt-6 text-lg text-balance">
					Arrange cards, pick your colours, share the link.
				</p>
				<Start class="mt-10" />
			</div>
			<div class="side side-right flex flex-col items-center lg:items-end lg:gap-10">
				<HeroCards side="right" />
			</div>
		</section>

		<section class="pb-24 sm:pb-32">
			<div class="mx-auto mb-12 max-w-xl text-center">
				<h2 class="{heading} text-3xl sm:text-4xl">It keeps itself up to date</h2>
				<p class="text-base-700 dark:text-base-300 mt-4 text-lg text-balance">
					Your music, your reviews, your posts. When you do something new, your website shows it.
				</p>
			</div>
			<Examples />
		</section>

		<section
			class="mx-auto flex max-w-3xl flex-col items-center gap-6 pb-24 text-center sm:flex-row sm:gap-10 sm:pb-32 sm:text-left"
		>
			<Art src={experiments} class="w-48 shrink-0 sm:w-56" />
			<div>
				<h2 class="{heading} text-3xl sm:text-4xl">Open source, and yours</h2>
				<p class="text-base-700 dark:text-base-300 mt-4 text-lg">
					Your website lives in your Atmosphere account, not on our servers, so you can take it
					anywhere. The code is open on
					<a
						href="https://github.com/flo-bit/blento"
						class="decoration-accent-400 font-medium underline decoration-2 underline-offset-4 hover:decoration-wavy"
					>
						GitHub
					</a>.
				</p>
			</div>
		</section>

		<section class="flex flex-col items-center pb-24 text-center">
			<h2 class="{heading} text-3xl sm:text-4xl">Make your website now</h2>
			<Start class="mt-8" />
		</section>
	</main>

	<footer
		class="text-base-500 dark:text-base-400 flex flex-wrap justify-center gap-x-5 gap-y-1 px-6 pb-8 text-xs"
	>
		<span>atmo.page, formerly Blento</span>
		<a href="/imprint" class={link}>Imprint</a>
		<a href="/privacy" class={link}>Privacy</a>
		<a href="/terms" class={link}>Terms</a>
	</footer>
</div>

<style>
	/* Desktop: three cards a side, staggered like blento.app's. Phone: one a side, above the text. */
	@media (width >= 64rem) {
		.side-left :global(.hero-card:nth-child(2)) {
			margin-left: 4rem;
		}
		.side-right :global(.hero-card:nth-child(2)) {
			margin-right: 4rem;
		}
	}
</style>
