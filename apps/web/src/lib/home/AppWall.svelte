<script lang="ts">
	import WallCard, { type WallCard as Card } from './WallCard.svelte';

	const apps = {
		'atmo.watch': 'https://atmo.watch',
		Popfeed: 'https://popfeed.social',
		Bluesky: 'https://bsky.app',
		'atmo.social': 'https://atmo.social',
		'teal.fm': 'https://teal.fm',
		Rocksky: 'https://rocksky.app',
		Leaflet: 'https://leaflet.pub',
		pckt: 'https://pckt.blog',
		Grain: 'https://grain.social',
		'atmo.rsvp': 'https://atmo.rsvp',
		Streamplace: 'https://stream.place',
		'plyr.fm': 'https://plyr.fm',
		npmx: 'https://npmx.dev'
	};
	type App = keyof typeof apps;
	// Ordered by what people do. The dense grid packs this order without gaps both ways:
	// four columns on desktop, two rows in the phone rail.
	const wall: { card: Card; label: string; from: App[]; size?: 'wide' | 'tall' }[] = [
		{ card: 'films', label: 'Film ratings', from: ['atmo.watch', 'Popfeed'], size: 'wide' },
		{ card: 'post', label: 'Latest post', from: ['Bluesky', 'atmo.social'] },
		{ card: 'plays', label: 'Recent plays', from: ['teal.fm', 'Rocksky'], size: 'tall' },
		{ card: 'blog', label: 'Blog posts', from: ['Leaflet', 'pckt'], size: 'tall' },
		{ card: 'photos', label: 'Photo gallery', from: ['Grain'] },
		{ card: 'events', label: 'Upcoming events', from: ['atmo.rsvp'] },
		{ card: 'stream', label: 'Latest livestream', from: ['Streamplace'] },
		{ card: 'guestbook', label: 'Guestbook', from: ['Bluesky'], size: 'tall' },
		{ card: 'song', label: 'Your music', from: ['plyr.fm'] },
		{ card: 'media', label: 'Photo or video', from: ['Bluesky'] },
		{ card: 'packages', label: 'Liked packages', from: ['npmx'] },
		{ card: 'records', label: 'Account collections', from: ['Bluesky', 'Grain', 'teal.fm'] }
	];
</script>

<section class="living" aria-label="Live cards from Atmosphere apps">
	<div class="wrap words">
		<h2>One account.<br /><em>Many apps.</em></h2>
		<p>
			Choose live cards from across the Atmosphere. They update as you post, listen and share.
			<strong>Already on Bluesky? Use that account.</strong>
		</p>
	</div>
	<div class="wall">
		{#each wall as { card, label, from, size } (card)}
			<figure class={size} class:photo={card === 'photos' || card === 'media'} aria-label={label}>
				<figcaption>
					{#each from as app, i (app)}
						{#if i}<span aria-hidden="true">·</span>{/if}
						<a href={apps[app]}>{app}</a>
					{/each}
				</figcaption>
				<WallCard {card} />
			</figure>
		{/each}
	</div>
</section>

<style>
	.living {
		padding-block: clamp(4rem, 8vw, 8rem) clamp(2rem, 5vw, 5rem);
	}
	.words {
		display: grid;
		grid-template-columns: 1fr 44%;
		align-items: center;
		gap: 1.4rem;
		padding-bottom: clamp(2rem, 4vw, 3.5rem);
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
	.wall {
		--row: 16.75rem;
		--inset: 0.875rem;
		display: grid;
		grid-auto-flow: dense;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		grid-auto-rows: var(--row);
		gap: 1.125rem;
		width: min(86%, 70rem);
		margin-inline: auto;
	}
	figure {
		position: relative;
		display: flex;
		flex-direction: column;
		min-width: 0;
		border-radius: 1.4rem;
		overflow: hidden;
		background: var(--paper);
		box-shadow:
			0 0 0 1px #11112a0d,
			0 2px 6px #0001,
			0 14px 28px -12px #11112a29;
	}
	:global(.dark) figure {
		box-shadow: 0 0 0 1px var(--rule);
	}
	.wide {
		grid-column: span 2;
	}
	.tall {
		grid-row: span 2;
	}
	figcaption {
		display: flex;
		align-self: flex-start;
		align-items: center;
		margin: var(--inset) var(--inset) 0;
		padding-inline: 0.35em;
		border-radius: 999px;
		background: color-mix(in srgb, var(--ink) 8%, var(--paper));
		color: var(--ink);
		font-size: 0.8125rem;
		font-weight: 550;
		letter-spacing: -0.02em;
		line-height: 1.75rem;
	}
	.photo figcaption {
		position: absolute;
		z-index: 1;
		background: var(--paper);
	}
	a {
		padding-inline: 0.48em;
		border-radius: inherit;
		text-underline-offset: 0.15em;
	}
	a:hover,
	a:focus-visible {
		text-decoration: underline;
	}
	a:focus-visible {
		outline: 2px solid currentColor;
	}
	/* Below four comfortable columns the wall becomes a two-row rail that runs off the edge. */
	@media (max-width: 1099px) {
		.wall {
			--edge: 7vw;
			grid-auto-flow: column dense;
			grid-template-columns: none;
			grid-template-rows: repeat(2, var(--row));
			grid-auto-columns: 13.5rem;
			gap: 0.9rem;
			width: auto;
			padding: 0.25rem var(--edge) 1.75rem;
			overflow-x: auto;
			scrollbar-width: none;
			scroll-snap-type: x proximity;
			scroll-padding-inline: var(--edge);
			overscroll-behavior-x: contain;
		}
		.wall::-webkit-scrollbar {
			display: none;
		}
		figure {
			scroll-snap-align: start;
		}
	}
	@media (max-width: 850px) {
		.wall {
			--edge: 5vw;
		}
	}
	@media (max-width: 760px) {
		.words {
			grid-template-columns: 1fr;
		}
		.words p {
			max-width: 28rem;
		}
	}
	/* Phones show the cards at three quarters size, so two columns and a hint of the next fit. */
	@media (max-width: 480px) {
		.wall {
			--row: 13rem;
			--inset: 0.55rem;
			grid-auto-columns: 10rem;
			gap: 0.7rem;
		}
		.wall :global(.card) {
			zoom: 0.74;
		}
		figure {
			border-radius: 1rem;
		}
		figcaption {
			font-size: 0.6875rem;
			line-height: 1.5rem;
		}
		a {
			padding-inline: 0.35em;
		}
	}
</style>
