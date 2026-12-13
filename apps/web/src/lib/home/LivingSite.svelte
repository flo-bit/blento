<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import LiveCard, { cards, event, post, type Card } from './LiveCard.svelte';
	import Portrait from './Portrait.svelte';
	let { card = $bindable() }: { card: Card } = $props();
	const examples = {
		'Film ratings': { action: 'rates a film', app: 'atmo.watch', label: 'rating' },
		'Latest post': { action: 'writes a post', app: 'Bluesky', label: 'post' },
		Events: { action: 'hosts an event', app: 'atmo.rsvp', label: 'event' }
	};
	const example = $derived(examples[card]);
</script>

<section class="wrap living">
	<div class="words">
		<h2>Your site <em>keeps up.</em></h2>
		<p>
			Use the same account across independent apps in the Atmosphere. Your live cards update
			automatically, without reopening atmo.page.<span>
				Already on Bluesky? You have an account.
			</span>
		</p>
	</div>
	<div class="example" aria-label="How live cards update" role="region">
		<div class="story" aria-live="polite">
			<div class="step">
				<h3>Leo {example.action} on <b>{example.app}</b></h3>
				<div class="source">
					{#key card}
						{#if card === 'Film ratings'}<img
								src="/home/night-bus.svg"
								alt="Night Bus"
								width="100"
								height="150"
							/>
							<div>
								<strong>Night Bus</strong><span class="stars">★★★★★</span>
								<p>“I’d watch two more hours of those lights.”</p>
							</div>
						{:else if card === 'Latest post'}<div>
								<div class="author"><Portrait /><strong>Leo Santos</strong></div>
								<p>{post}</p>
							</div>
						{:else}<div class="ticket">
								<div>
									<strong>{event}</strong>
									<p>July 12 · 8:00 PM<br />Lisbon</p>
								</div>
								<div class="date">12<small>JUL</small></div>
							</div>{/if}
					{/key}
				</div>
			</div>
			<svg
				class="arrow"
				viewBox="0 0 118 68"
				fill="none"
				stroke="var(--ink)"
				stroke-linecap="round"
				stroke-linejoin="round"
				stroke-width="4"
				aria-hidden="true"
			>
				<path d="M5 38C36 75 78 24 61 14C44 4 25 62 110 30M94 21L111 30L101 47" />
			</svg>
			<div class="step">
				<h3>His {example.label} appears on <b>his site</b></h3>
				<div class="result">
					<div class="author"><Portrait />Leo Santos <span>atmo.page</span></div>
					{#key card}<div class="update"><LiveCard {card} updated /></div>{/key}
				</div>
			</div>
		</div>
		<div class="options" role="group" aria-label="Live card examples">
			{#each cards as choice, i (choice)}
				<Button
					variant="ghost"
					class="rounded-full px-4"
					aria-pressed={choice === card}
					onclick={() => (card = choice)}
				>
					{['Movies', 'Posts', 'Events'][i]}
				</Button>
			{/each}
		</div>
	</div>
	<div class="apps">
		<div>
			<h3>Review a film</h3>
			<a href="https://atmo.watch">atmo.watch</a> or <a href="https://popfeed.social">Popfeed</a>
		</div>
		<div>
			<h3>Share a post</h3>
			<a href="https://atmo.social">atmo.social</a> or <a href="https://bsky.app">Bluesky</a>
		</div>
		<div>
			<h3>Host an event</h3>
			<a href="https://atmo.rsvp">atmo.rsvp</a>
		</div>
	</div>
</section>

<style>
	.living {
		padding-block: clamp(4rem, 8vw, 8rem);
	}
	.words {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1.2rem;
	}
	.words em {
		white-space: nowrap;
	}
	.words p span {
		display: block;
		margin-top: 0.7em;
	}
	.words p {
		max-width: 28rem;
		font-size: clamp(1rem, 1.42vw, 1.22rem);
		letter-spacing: -0.02em;
		line-height: 1.5;
		color: var(--dim);
	}
	.example {
		margin: clamp(2rem, 4vw, 4rem) 0 3rem;
		background: color-mix(in srgb, var(--ink) 5%, var(--paper));
		border-radius: 2rem;
		padding: clamp(1.4rem, 4vw, 3rem) 5% 2rem;
	}
	.story {
		display: grid;
		grid-template-columns: 41% 14% 41%;
		gap: 2%;
		align-items: center;
		max-width: 58rem;
		margin: auto;
	}
	.step {
		container-type: inline-size;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1.25rem;
	}
	h3 {
		font-size: clamp(1rem, 1.45vw, 1.18rem);
		line-height: 1.35;
		letter-spacing: -0.03em;
		text-align: center;
	}
	.story h3 {
		font-size: max(0.96rem, 5.1cqw);
		min-height: 2.7em;
		display: block;
		text-wrap: balance;
		align-content: center;
	}
	.source,
	.result {
		display: flex;
		border-radius: 6cqw;
		box-shadow:
			0 10px 24px -8px #170e421f,
			0 0 0 1px #0000000a;
		font-size: 4.7cqw;
		letter-spacing: -0.02em;
		color: #201d27;
		width: 100%;
		height: 68cqw;
	}
	.source {
		background: white;
		align-items: center;
		padding: 6cqw;
		gap: 5cqw;
		font-size: 5.1cqw;
		line-height: 1.3;
	}
	.source img {
		width: 37cqw;
		box-shadow: 0 2cqw 4cqw #28134533;
		border-radius: 2.4cqw;
		transform: rotate(-4deg);
	}
	strong {
		display: block;
		font-weight: 680;
		letter-spacing: -0.045em;
		font-size: 6cqw;
	}
	.source p {
		margin-top: 2cqw;
		color: #49434e;
	}
	.stars {
		font-size: 6cqw;
		letter-spacing: -0.05em;
		color: #e48c0a;
	}
	.ticket {
		display: flex;
		width: 100%;
		align-items: center;
		justify-content: space-between;
	}
	.date {
		background: #ffdedf;
		padding: 2cqw 5cqw;
		color: #992647;
		border-radius: 3cqw;
		font-size: 10cqw;
		font-weight: 720;
		text-align: center;
	}
	.date small {
		display: block;
		font-size: 5cqw;
	}
	.arrow {
		margin-top: 4rem;
		width: 100%;
	}
	.result {
		background: #fff2f5;
		flex-direction: column;
		justify-content: center;
		gap: 3.5cqw;
		padding: 4cqw 7cqw;
	}
	.author {
		display: flex;
		align-items: center;
		gap: 2.4cqw;
		font-weight: 680;
		letter-spacing: -0.04em;
	}
	.author :global(svg) {
		width: 11cqw;
	}
	.author span {
		margin-left: auto;
		font-weight: 500;
		opacity: 0.65;
		font-size: 4cqw;
	}
	.update {
		width: 100%;
		aspect-ratio: 2.1;
		overflow: hidden;
		border-radius: 5cqw;
	}
	@media (prefers-reduced-motion: no-preference) {
		.update {
			animation: land 0.45s ease-out;
		}
		@keyframes land {
			from {
				transform: translateX(-1.5rem) rotate(-4deg);
				opacity: 0.2;
			}
		}
	}
	.options {
		display: flex;
		justify-content: center;
		gap: 0.3rem;
		margin-top: 2.1rem;
	}
	.options :global(button) {
		font-size: 0.95rem;
		color: var(--dim);
	}
	.options :global([aria-pressed='true']) {
		background: var(--paper);
		box-shadow: 0 2px 6px #0001;
		color: inherit;
	}
	.apps {
		display: flex;
		gap: 1rem;
		justify-content: space-around;
		font-size: clamp(1rem, 1.45vw, 1.18rem);
		color: var(--dim);
		text-align: center;
		letter-spacing: -0.025em;
	}
	.apps h3 {
		font-size: 1.12em;
		font-weight: 620;
		margin-bottom: 0.6rem;
		color: #18181b;
	}
	:global(.dark) .apps h3 {
		color: #fafafa;
	}
	a {
		color: var(--ink);
		font-weight: 550;
		text-decoration: underline;
		text-underline-offset: 0.2em;
		text-decoration-thickness: 1px;
		white-space: nowrap;
	}
	a:hover {
		text-decoration-style: wavy;
	}
	@media (max-width: 980px) {
		.living {
			max-width: 44rem;
		}
		.words {
			display: block;
		}
		.words p {
			margin-top: 1rem;
			max-width: none;
		}
	}
	@media (max-width: 740px) {
		.living {
			max-width: 34rem;
		}
		.example {
			padding: 1.6rem 1rem 1.2rem;
			margin-bottom: 1.8rem;
			border-radius: 1.4rem;
		}
		.story {
			display: flex;
			flex-direction: column;
			gap: 0.3rem;
		}
		.step {
			width: min(100%, 19rem);
			gap: 0.65rem;
		}
		.story h3 {
			min-height: 0;
			font-size: 1rem;
		}
		.arrow {
			width: 3.25rem;
			margin: 0.5rem 0;
			transform: rotate(85deg);
		}
		.source {
			height: 41cqw;
			padding: 4cqw 6cqw;
			font-size: 4.9cqw;
		}
		.source img {
			width: 24cqw;
		}
		.source p {
			margin-top: 0.7cqw;
		}
		.stars {
			font-size: 5cqw;
		}
		.options {
			margin-top: 1.3rem;
			gap: 0;
		}
		.options :global(button) {
			padding-inline: 0.85rem;
			font-size: 0.88rem;
		}
		.apps {
			display: grid;
			grid-template-columns: 100%;
			gap: 0;
			text-align: left;
		}
		.apps > div {
			padding-block: 1.15rem;
			display: flex;
			align-items: baseline;
			gap: 0.32rem;
			border-bottom: 1px solid var(--rule);
			flex-wrap: wrap;
		}
		.apps h3 {
			text-align: left;
			margin: 0 auto 0 0;
			font-size: 1rem;
		}
	}
	@media (max-width: 440px) {
		.apps h3 {
			width: 100%;
			margin-bottom: 0.2rem;
		}
	}
</style>
