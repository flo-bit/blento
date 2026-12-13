<script lang="ts">
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import { Button } from '@atmo-dev/kit';
	import { onMount } from 'svelte';
	import { user } from '#lib/atproto/index.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import Head from '#lib/website/view/Head.svelte';
	import Gallery from './Gallery.svelte';
	import LivingSite from './LivingSite.svelte';
	import Bento from './Bento.svelte';
	import Garden from './Garden.svelte';
	import Start from './Start.svelte';
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	const origin = (PUBLIC_DOMAIN || 'https://atmo.page').replace(/\/$/, '');
</script>

<Head
	favicon={null}
	title="atmo.page · Make a website that feels like you"
	description="Build a free personal website with your own art, photos and links. Add live cards for posts and film reviews from across the Atmosphere."
	url="{origin}/"
	image="{origin}/atmo/og-home.png"
	accentColor="blue"
	baseColor="zinc"
/>
<svelte:head>
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="atmo.page" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta
		property="og:image:alt"
		content="atmo.page: Make a website that feels like you. Mina’s Blento grid of photos from Japan."
	/>
</svelte:head>

<div class="landing min-h-dvh bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
	<header class="flex items-center justify-between px-5 py-5 sm:px-10 sm:py-7">
		<div class="flex items-center gap-2 text-xl font-bold tracking-[-.065em] min-[360px]:text-2xl">
			<svg width="31" height="31" viewBox="-16 -16 32 32" aria-hidden="true" fill="var(--ink)">
				{#each [0, 45, 90, 135] as a (a)}<rect
						x="-3.1"
						y="-16"
						width="6.2"
						height="32"
						rx="3.1"
						transform="rotate({a})"
					/>{/each}
			</svg>atmo.page
		</div>
		<div class="flex items-center gap-2 sm:gap-5">
			<ThemeToggle />
			{#if !user.isLoggedIn}
				<Button
					variant="secondary"
					disabled={!ready}
					class={`rounded-full px-5 text-sm ${user.pending ? 'invisible' : ''}`}
					onclick={() => atProtoLoginModalState.show()}
				>
					Sign in
				</Button>
			{/if}
		</div>
	</header>
	<main>
		<section class="intro wrap">
			<h1>
				Make a website<br />that feels
				<em>
					like you.<svg
						viewBox="0 0 310 25"
						fill="none"
						stroke="currentColor"
						stroke-linecap="round"
						aria-hidden="true"
					>
						<path d="M4 20Q131 -4 305 13Q186 5 88 22" stroke-width="4" />
					</svg>
				</em>
			</h1>
			<div class="lead">
				<p>Give your photos, writing and favorite things a home that stays up to date.</p>
				<Start />
			</div>
		</section>
		<Gallery />
		<Bento />
		<LivingSite />
		<section class="end">
			<h2>See you <em>on the web.</em></h2>
			<Start />
			<Garden />
		</section>
	</main>
	<footer
		class="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 bg-[#2941cd] px-5 py-7 text-sm text-white sm:px-10"
	>
		<span class="w-full text-center sm:mr-auto sm:w-auto">atmo.page, formerly Blento</span>
		<a href="https://github.com/flo-bit/blento">GitHub</a><a href="/imprint">Imprint</a><a
			href="/privacy"
		>
			Privacy
		</a><a href="/terms">Terms</a>
	</footer>
</div>

<style>
	.landing {
		--ink: #334bf5;
		--dim: #54545d;
		--rule: #dedee3;
		--paper: #fff;
		overflow: clip;
	}
	:global(.dark) .landing {
		--ink: #9daaff;
		--dim: #b3b3bd;
		--rule: #353539;
		--paper: #18181b;
	}
	.landing :global(.wrap) {
		width: min(86%, 70rem);
		margin-inline: auto;
	}
	.intro {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 2rem;
		padding-block: clamp(3rem, 5vw, 6rem) clamp(2rem, 3.25vw, 4rem);
	}
	h1,
	.landing :global(h2) {
		font-size: clamp(3rem, 6.6vw, 5.55rem);
		font-weight: 560;
		letter-spacing: -0.065em;
		line-height: 1.02;
	}
	h1 em {
		position: relative;
		white-space: nowrap;
	}
	h1 svg {
		position: absolute;
		width: 100%;
		left: 0;
		bottom: -0.17em;
		transform: rotate(-2deg);
	}
	.landing :global(em) {
		font-family: Georgia, 'Times New Roman', serif;
		color: var(--ink);
		font-weight: 400;
		font-size: 1.1em;
		letter-spacing: -0.06em;
		margin-left: 0.05em;
	}
	.lead {
		max-width: min(28vw, 20rem);
		font-size: clamp(1rem, 1.42vw, 1.22rem);
		letter-spacing: -0.025em;
		line-height: 1.4;
	}
	.lead p {
		margin-bottom: 1.4rem;
	}
	.end {
		text-align: center;
		display: grid;
		justify-items: center;
		gap: 2.1rem;
		padding-top: clamp(4rem, 7vw, 7.5rem);
		background: var(--paper);
		grid-template-columns: 100%;
		overflow: clip;
	}
	.landing :global(h2) {
		font-size: clamp(2.65rem, 5.25vw, 4.6rem);
		text-wrap: balance;
	}
	.landing .end h2 {
		font-size: clamp(2.65rem, 6.6vw, 5.75rem);
		padding: 0 1rem;
	}
	.end :global(.garden) {
		justify-self: start;
	}
	footer a:hover {
		text-decoration: underline;
	}
	@media (min-width: 851px) and (max-height: 820px) {
		header {
			padding-block: 1.1rem;
		}
		.intro {
			padding-block: clamp(2rem, 5.2vh, 3rem) 1.65rem;
		}
		h1 {
			font-size: clamp(3rem, 9.5vh, 6.6vw);
		}
	}
	@media (max-width: 850px) {
		.intro {
			flex-direction: column;
			text-align: center;
			gap: 2.1rem;
			padding-block: clamp(2.15rem, 6vw, 3.5rem) 1.15rem;
		}
		.lead {
			max-width: 22rem;
		}
		.landing :global(.wrap) {
			width: 90%;
		}
		h1 {
			font-size: clamp(2.25rem, 10.45vw, 4.7rem);
		}
		.lead p {
			margin: 0 auto 1.15rem;
			max-width: 21rem;
			text-wrap: balance;
		}
	}
</style>
