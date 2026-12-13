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
	import Start from './Start.svelte';
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	let mina = $state({ background: '#fff5d8', font: '' });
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
		content="atmo.page: Make a website that feels like you. A dog in a red scarf bounds through flowers."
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
			<h1>Make a website<br />that feels <em>like you.</em></h1>
			<div class="lead">
				<p>Arrange photos, links and little life updates on your own personal site.</p>
				<Start />
			</div>
		</section>
		<Gallery bind:mina />
		<LivingSite {mina} />
		<section class="wrap end">
			<h2>Your <em>turn.</em></h2>
			<Start />
		</section>
	</main>
	<footer
		class="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 px-5 pb-9 text-sm text-zinc-600 sm:px-10 dark:text-zinc-400"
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
	.intro,
	.end {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 2rem;
	}
	.intro {
		padding-block: clamp(1.5rem, 3vw, 3rem) clamp(2.5rem, 4vw, 4rem);
	}
	h1,
	h2,
	.landing :global(.living-title) {
		font-size: clamp(3rem, 6.6vw, 5.55rem);
		font-weight: 560;
		letter-spacing: -0.065em;
		line-height: 1.02;
	}
	em {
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
		border-top: 1px solid var(--rule);
		padding-block: clamp(4rem, 9vw, 9rem);
	}
	h2 {
		font-size: clamp(2.6rem, 5.6vw, 5rem);
	}
	footer a:hover {
		text-decoration: underline;
	}
	@media (max-width: 850px) {
		.intro,
		.end {
			flex-direction: column;
			text-align: center;
			gap: 1.2rem;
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
		.intro {
			padding-block: 1.6rem 2.25rem;
		}
		.lead p {
			margin: 0 auto 1.15rem;
			max-width: 21rem;
			text-wrap: balance;
		}
	}
</style>
