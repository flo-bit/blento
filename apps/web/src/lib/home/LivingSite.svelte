<script lang="ts">
	import LiveCard, { cards } from './LiveCard.svelte';
</script>

<section class="wrap living" aria-label="How live cards update">
	<div class="words">
		<h2>One account.<br /><em>Many apps.</em></h2>
		<p>
			Sign in to independent apps across the Atmosphere with the same account. You choose which live
			cards to add to your site. They update automatically.
			<strong>Already on Bluesky? Use that account.</strong>
		</p>
	</div>
	{#each cards as card (card)}
		<div class="story">
			<div>
				{#if card === 'Film ratings'}
					<h3>
						Rate a film on <a href="https://atmo.watch">atmo.watch</a> or
						<a href="https://popfeed.social">Popfeed</a>.
					</h3>
					<p>Your latest picks appear on your site, stars and all.</p>
				{:else if card === 'Latest post'}
					<h3>
						Post on <a href="https://atmo.social">atmo.social</a> or
						<a href="https://bsky.app">Bluesky</a>.
					</h3>
					<p>Your latest post shows up on your homepage. No need to post twice.</p>
				{:else}
					<h3>Host an event on <a href="https://atmo.rsvp">atmo.rsvp</a>.</h3>
					<p>Your next event shows up with the time and place.</p>
				{/if}
			</div>
			<svg
				viewBox="0 0 118 68"
				fill="none"
				stroke="var(--ink)"
				stroke-linecap="round"
				stroke-linejoin="round"
				stroke-width="3.5"
				aria-hidden="true"
			>
				{#if card === 'Film ratings'}
					<path d="M5 38C36 75 78 24 61 14C44 4 25 62 110 30M94 21L111 30L101 47" />
				{:else if card === 'Latest post'}
					<path d="M5 19Q43 60 111 27M91 22L112 26L102 45" />
				{:else}
					<path d="M6 48Q26 10 54 31T111 25M93 25L112 24L108 42" />
				{/if}
			</svg>
			<div class="result" role="group" aria-label="{card} on your website">
				<LiveCard {card} updated />
			</div>
		</div>
	{/each}
</section>

<style>
	.living {
		padding-block: clamp(4rem, 8vw, 8rem) clamp(2rem, 5vw, 5rem);
	}
	.words,
	.story {
		display: grid;
		align-items: center;
		justify-content: space-between;
	}
	.words {
		grid-template-columns: 1fr 44%;
		gap: 1.4rem;
		padding-bottom: clamp(2.4rem, 5vw, 5rem);
	}
	p {
		font-size: clamp(1rem, 1.42vw, 1.22rem);
		letter-spacing: -0.02em;
		line-height: 1.5;
		color: var(--dim);
		text-wrap: pretty;
	}
	strong {
		display: block;
		margin-top: 0.8em;
		font-weight: 580;
		color: var(--color-zinc-900);
	}
	:global(.dark) strong {
		color: white;
	}
	.story {
		grid-template-columns: 47% 10% 34%;
		border-top: 1px solid var(--rule);
		padding-block: clamp(2rem, 3.4vw, 3.25rem);
	}
	h3 {
		font-size: clamp(1.6rem, 2.45vw, 2.12rem);
		font-weight: 540;
		line-height: 1.17;
		letter-spacing: -0.05em;
		text-wrap: balance;
		margin-bottom: 0.5em;
	}
	a {
		color: var(--ink);
		text-underline-offset: 0.13em;
		text-decoration: underline;
		text-decoration-thickness: 1.5px;
	}
	a:hover {
		text-decoration-thickness: 3px;
	}
	.story p {
		max-width: 24rem;
	}
	.story svg {
		width: 100%;
		max-width: 6rem;
		justify-self: center;
	}
	.result {
		width: min(100%, 20.5rem);
		aspect-ratio: 2 / 1;
		justify-self: center;
		border-radius: 1.4rem;
		overflow: hidden;
		box-shadow:
			0 0 0 1px #11112a0d,
			0 2px 6px #0001,
			0 14px 28px -12px #11112a29;
	}
	@media (max-width: 760px) {
		.words,
		.story {
			grid-template-columns: 1fr;
			gap: 1.4rem;
		}
		.words p,
		.story p,
		h3 {
			max-width: 28rem;
		}
		.story svg {
			display: none;
		}
		.result {
			justify-self: start;
		}
	}
</style>
