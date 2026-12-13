<script lang="ts" module>
	export const cards = ['Film ratings', 'Latest post', 'Events'] as const;
	export type Card = (typeof cards)[number];
	export const post = 'I found a cinema that lets you bring your dog.';
	export const event = 'Rooftop film club';
</script>

<script lang="ts">
	import { siBluesky } from 'simple-icons';
	let {
		card,
		updated = false,
		author = 'Leo Santos'
	}: { card: Card; updated?: boolean; author?: string } = $props();
</script>

<div class="live-card">
	{#if card === 'Film ratings'}
		<div class="films">
			{#each updated ? ['Night Bus', 'Figs', 'Orbit'] : ['Figs', 'Orbit', 'High Noon'] as title (title)}
				<span
					class="poster"
					class:figs={title === 'Figs'}
					class:orbit={title === 'Orbit'}
					class:night={title === 'Night Bus'}
				>
					{#if title === 'Night Bus'}<img
							src="/home/night-bus.svg"
							alt="Night Bus"
							draggable="false"
						/>{:else}{title}{/if}
					<span class="stars">
						{'★'.repeat(title === 'Night Bus' || title === 'Orbit' ? 5 : 4)}
					</span>
				</span>
			{/each}
		</div>
	{:else if card === 'Latest post'}
		<div class="entry">
			<div class="who">
				<img
					class="rounded-full"
					src="/home/leo.webp"
					alt=""
					width="220"
					height="220"
					loading="lazy"
				/><strong class="truncate">{author}</strong>
				<svg viewBox="0 0 24 24" fill="#147af4"><path d={siBluesky.path} /></svg>
			</div>
			<span>{updated ? post : 'I’m making a short film about the last tram home.'}</span>
		</div>
	{:else}
		<div class="entry">
			<b>Upcoming events</b>
			<div class="date">
				<strong>{updated ? '12' : '24'}<small>JUL</small></strong>
				<div><b>{updated ? event : 'Summer screenings'}</b><br />Lisbon · 8:00 PM</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.live-card {
		container-type: inline-size;
		color: #1b1721;
		width: 100%;
		height: 100%;
		background: #fff;
		text-align: left;
	}
	.films {
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 3cqw;
		padding: 4cqw;
	}
	.poster {
		position: relative;
		width: 28.6cqw;
		aspect-ratio: 2/3;
		border-radius: 3cqw;
		display: flex;
		align-items: center;
		flex-direction: column;
		overflow: hidden;
		padding: 3cqw 0;
		color: white;
		background:
			radial-gradient(circle at 50% 62%, #ffb717 20%, transparent 21%),
			linear-gradient(155deg, #d73416 65%, #431830 65%);
		font: 800 4.9cqw/1 'Geist Variable';
		letter-spacing: -0.07em;
	}
	.figs {
		background:
			radial-gradient(ellipse at 38% 54%, #721b38 21%, transparent 22%),
			radial-gradient(ellipse at 69% 59%, #af3743 22%, transparent 23%), #ff9288;
		font: italic 8cqw/1 Georgia;
		color: #48132f;
	}
	.orbit {
		background: repeating-radial-gradient(ellipse at 25% 80%, #091447 0 5%, #314cc4 6% 8%);
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}
	.night img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.stars {
		position: absolute;
		inset: auto 0 0;
		background: linear-gradient(transparent, #090916bf);
		padding: 6cqw 0 2cqw;
		text-align: center;
		font: 500 4.5cqw/1 Arial;
		letter-spacing: 0;
		color: #ffdc54;
	}
	.entry {
		display: flex;
		flex-direction: column;
		gap: 3cqw;
		height: 100%;
		justify-content: center;
		padding: 5.5cqw;
		font-size: 5.35cqw;
		line-height: 1.26;
		letter-spacing: -0.025em;
	}
	.who,
	.date {
		display: flex;
		align-items: center;
		gap: 3cqw;
	}
	.who {
		font-weight: 680;
	}
	.who img {
		height: auto;
		width: 11cqw;
	}
	.who svg:last-child {
		margin-left: auto;
		width: 7cqw;
	}
	.date {
		font-size: 4.7cqw;
	}
	.date strong {
		padding: 1cqw 4cqw;
		text-align: center;
		background: #ffdedf;
		color: #992647;
		border-radius: 3cqw;
		font-size: 8cqw;
	}
	.date small {
		display: block;
		font-size: 4cqw;
	}
</style>
