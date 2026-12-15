<script lang="ts" module>
	import { event, post } from './LiveCard.svelte';

	export type WallCard =
		| 'films'
		| 'post'
		| 'plays'
		| 'blog'
		| 'photos'
		| 'events'
		| 'stream'
		| 'guestbook'
		| 'song'
		| 'media'
		| 'packages'
		| 'records';

	const films = [
		{ title: 'Night Bus', stars: 5 },
		{ title: 'Figs', stars: 4 },
		{ title: 'Orbit', stars: 5 },
		{ title: 'High Noon', stars: 4 }
	];
	const plays = [
		['Last Tram Home', 'Marés', '4m'],
		['Paper Lanterns', 'Sol Baixo', '9m'],
		['Slow Ferry', 'The Quiet Hours', '1h'],
		['Blue Hour', 'Nove Luas', '1h'],
		['Cobblestones', 'Marés', '3h'],
		['Matinee', 'Sol Baixo', '5h'],
		['Tide Pools', 'Side A', '1d'],
		['Projector Hum', 'The Quiet Hours', '1d'],
		['Sardine Season', 'Nove Luas', '2d']
	];
	const articles = [
		[
			'Jun 28, 2026',
			'Every cinema in Lisbon, ranked by snacks',
			'Eleven screens, one dog and a lot of popcorn. The winner sells pastéis at the bar.'
		],
		[
			'May 3, 2026',
			'What my dog taught me about framing',
			'Get low, wait longer than feels polite, and always keep a treat in your pocket.'
		]
	];
	const events = [
		[event, 'Sun, Jul 12 at 8:00 PM', 'Lisbon, Portugal'],
		['Summer screenings', 'Fri, Jul 24 at 9:30 PM', 'Lisbon, Portugal']
	];
	const replies = [
		['Marta', '2h', 'Your site sent me down a three hour film rabbit hole. Thank you.'],
		['Jonas', '1d', 'Came for the dog photos, stayed for the snack rankings.'],
		['Aiko', '3d', 'Save me a seat at the rooftop film club!'],
		['Rui', '5d', 'Night Bus is so good. Five stars is correct.']
	];
	const packages = [
		['svelte', '2h'],
		['@atproto/api', '1d'],
		['sharp', '3d'],
		['vite', '6d'],
		['date-fns', '2w']
	];
	const records = [
		'app.bsky.feed.post',
		'app.bsky.feed.like',
		'fm.teal.alpha.feed.play',
		'social.grain.gallery'
	];
</script>

<script lang="ts">
	import { siBluesky } from 'simple-icons';
	let { card }: { card: WallCard } = $props();
</script>

<div class="card {card}">
	{#if card === 'films'}
		{#each films as film (film.title)}
			<span class="poster">
				<span class:figs={film.title === 'Figs'} class:orbit={film.title === 'Orbit'}>
					{#if film.title === 'Night Bus'}<img
							src="/home/night-bus.svg"
							alt="Night Bus"
							loading="lazy"
							draggable="false"
						/>{:else}{film.title}{/if}
					<span class="stars" aria-label="{film.stars} of 5 stars">
						{'★'.repeat(film.stars)}<i>{'★'.repeat(5 - film.stars)}</i>
					</span>
				</span>
			</span>
		{/each}
	{:else if card === 'post'}
		<div class="who">
			<img src="/home/leo.webp" alt="" width="220" height="220" loading="lazy" />
			<b>Leo Santos</b><small>2h</small>
			<svg viewBox="0 0 24 24" fill="#147af4" aria-hidden="true">
				<path d={siBluesky.path} />
			</svg>
		</div>
		<p>{post}</p>
	{:else if card === 'plays'}
		{#each plays as [track, artist, time], i (track)}
			<div class="row">
				<span class="art" style:--i={i}></span>
				<div><b>{track}</b><span>{artist}</span></div>
				<small>{time} ago</small>
			</div>
		{/each}
	{:else if card === 'blog'}
		{#each articles as [date, title, text] (title)}
			<article><small>{date}</small><b>{title}</b>{text}</article>
		{/each}
	{:else if card === 'photos'}
		<div>
			<span class="tall"><img src="/home/lisbon.webp" alt="" loading="lazy" /></span>
			<span><img src="/home/corgi.webp" alt="" loading="lazy" /></span>
		</div>
		<div>
			<span><img class="rails" src="/home/lisbon.webp" alt="" loading="lazy" /></span>
			<span class="tall"><img class="tram" src="/home/lisbon.webp" alt="" loading="lazy" /></span>
		</div>
	{:else if card === 'events'}
		<div class="head">
			<span class="icon">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
					/>
				</svg>
			</span>
			<b>Events</b>
		</div>
		{#each events as [name, time, place] (name)}
			<div class="event">
				<div>
					<b>{name}</b>
				</div>
				<small>{time}</small>
				<small>{place}</small>
			</div>
		{/each}
	{:else if card === 'stream'}
		<div class="head">
			<b>Latest Livestream</b>
		</div>
		<div class="status">
			<small>Started 12m ago</small><span class="chip">● live</span>
		</div>
		<strong>Cutting the tram film, with snacks</strong>
	{:else if card === 'guestbook'}
		<span class="chip">Add a comment on Bluesky</span>
		{#each replies as [name, time, text] (name)}
			<div class="reply">
				<span class="face">{name[0]}</span>
				<div><b>{name}</b><small>{time}</small></div>
				<p>{text}</p>
			</div>
		{/each}
	{:else if card === 'song'}
		<div class="player">
			<span class="disc"></span>
			<div><b>Tide Pools</b><small>Leo Santos</small></div>
		</div>
		<div class="player">
			<span class="play">
				<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
					<path d="M8 5.5v13l11-6.5Z" />
				</svg>
			</span>
			<span class="progress"><i></i></span>
			<small>3:24</small>
		</div>
	{:else if card === 'media'}
		<img src="/home/corgi.webp" alt="" loading="lazy" />
		<span class="open">
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="m4.5 19.5 15-15m0 0H8.25m11.25 0v11.25"
				/>
			</svg>
		</span>
	{:else if card === 'packages'}
		{#each packages as [name, time] (name)}
			<div class="row">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9"
					/>
				</svg>
				<b>{name}</b>
				<small>{time} ago</small>
			</div>
		{/each}
	{:else}
		<div class="head"><b>AT Protocol collections</b><span class="chip">{records.length}</span></div>
		<div class="chips">
			{#each records as record (record)}<span class="chip">{record}</span>{/each}
		</div>
	{/if}
</div>

<style>
	/* Sizes follow the published card views (text-sm rows, p-4, rounded-xl), not the page scale. */
	.card {
		--muted: #71717b;
		position: relative;
		flex: 1;
		min-height: 0;
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		font-size: 0.875rem;
		line-height: 1.25rem;
		text-align: left;
		letter-spacing: 0;
	}
	:global(.dark) .card {
		--muted: #9f9fa9;
	}
	b {
		font-weight: 600;
	}
	small {
		font-size: 0.75rem;
		line-height: 1rem;
		color: var(--muted);
		white-space: nowrap;
	}
	.chip {
		flex: none;
		border-radius: 1rem;
		border: 1px solid color-mix(in oklab, var(--ink) 18%, transparent);
		background: color-mix(in oklab, var(--ink) 12%, transparent);
		color: color-mix(in oklab, var(--ink) 70%, black);
		padding: 0.125rem 0.5rem;
		font-size: 0.75rem;
		font-weight: 500;
		white-space: nowrap;
	}
	:global(.dark) .chip {
		color: var(--ink);
	}
	.head {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.row b {
		color: var(--ink);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.row small {
		margin-left: auto;
	}

	.films {
		flex-direction: row;
		align-items: center;
		gap: 0.65rem;
	}
	.poster {
		container-type: inline-size;
		position: relative;
		flex: 1;
		aspect-ratio: 2/3;
		border-radius: 0.75rem;
		overflow: hidden;
	}
	@media (max-width: 1099px) {
		.poster:last-child {
			display: none;
		}
	}
	.poster > span {
		position: absolute;
		inset: 0;
		padding-top: 10cqw;
		text-align: center;
		color: white;
		background:
			radial-gradient(circle at 50% 62%, #ffb717 20%, transparent 21%),
			linear-gradient(155deg, #d73416 65%, #431830 65%);
		font: 800 17cqw/1 'Geist Variable';
		letter-spacing: -0.07em;
	}
	.poster > .figs {
		background:
			radial-gradient(ellipse at 38% 54%, #721b38 21%, transparent 22%),
			radial-gradient(ellipse at 69% 59%, #af3743 22%, transparent 23%), #ff9288;
		font: italic 28cqw/1 Georgia;
		color: #48132f;
	}
	.poster > .orbit {
		background: repeating-radial-gradient(ellipse at 25% 80%, #091447 0 5%, #314cc4 6% 8%);
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}
	.poster img,
	.media img,
	.photos img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.stars {
		position: absolute;
		inset: auto 0 0;
		background: linear-gradient(transparent, #090916cc);
		padding: 22cqw 0 7cqw;
		font: 500 14cqw/1 Arial;
		letter-spacing: 0.02em;
		color: #ffdc54;
	}
	.stars i {
		font-style: normal;
		color: #fff6;
	}

	.post {
		justify-content: center;
		gap: 0.75rem;
	}
	.who {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.who img {
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 50%;
	}
	.who b {
		white-space: nowrap;
	}
	.who svg {
		width: 1.25rem;
		margin-left: auto;
	}
	.post p {
		font-size: 1.0625rem;
		line-height: 1.4;
		letter-spacing: -0.015em;
	}

	.art {
		flex: none;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 0.5rem;
		background:
			radial-gradient(circle at 50% 50%, #fff 0 7%, #18181b 8% 14%, transparent 15%),
			conic-gradient(from calc(var(--i) * 47deg), #d73416, #ffb717, #ff9288, #314cc4, #d73416);
	}
	.plays,
	.guestbook,
	.records,
	.packages {
		justify-content: space-evenly;
	}
	.plays small {
		align-self: start;
		margin-top: 0.15rem;
	}
	.plays .row > div {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 0.25rem;
	}
	.plays .row span:not(.art) {
		font-size: 0.75rem;
		line-height: 1rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.blog {
		justify-content: center;
		padding: 1.5rem 1.25rem;
		gap: 2rem;
	}
	article {
		display: grid;
		color: var(--dim);
		line-height: 1.5rem;
	}
	article b {
		margin-block: 0.6rem 0.75rem;
		font-size: 1.125rem;
		line-height: 1.5rem;
		color: var(--color-zinc-900);
		text-wrap: balance;
	}
	:global(.dark) article b {
		color: white;
	}

	.photos {
		flex-direction: row;
		gap: 0.2rem;
		padding: 0;
	}
	.photos div {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}
	.photos span {
		flex: 1;
		position: relative;
		overflow: hidden;
	}
	.photos .tall {
		flex: 1.4;
	}
	.photos .rails {
		scale: 2.1;
		transform-origin: 40% 100%;
	}
	.photos .tram {
		scale: 2.4;
		transform-origin: 49% 40%;
	}

	.events {
		gap: 0.25rem;
	}
	.events .head {
		margin-bottom: 0.5rem;
	}
	.icon {
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border: 1px solid var(--rule);
		border-radius: 0.75rem;
	}
	.icon svg {
		width: 1rem;
	}
	.event {
		display: grid;
		gap: 0.25rem;
		padding: 0.5rem;
	}
	.event div {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.event b {
		flex: 1;
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.stream .head b {
		font-size: 1rem;
	}
	.status {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: -0.5rem;
	}
	.status small {
		font-weight: 500;
		color: inherit;
	}
	strong {
		font-size: 1.25rem;
		line-height: 1.75rem;
		font-weight: 600;
		color: var(--ink);
		text-wrap: balance;
	}

	.guestbook {
		gap: 0;
	}
	.guestbook > .chip {
		align-self: end;
		padding-block: 0.25rem;
		margin-bottom: 1rem;
	}
	.reply {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.375rem 0.5rem;
		align-items: center;
		padding-bottom: 0.875rem;
		margin-bottom: 0.875rem;
		border-bottom: 1px solid var(--rule);
	}
	.reply:last-child {
		border: 0;
	}
	.reply div {
		display: flex;
		gap: 0.375rem;
		align-items: baseline;
	}
	.face {
		display: grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 50%;
		background: var(--rule);
		font-size: 0.75rem;
		font-weight: 600;
	}
	.reply p {
		grid-column: 1 / -1;
	}

	.song {
		justify-content: center;
	}
	.player {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.player div {
		display: grid;
		min-width: 0;
		gap: 0.125rem;
	}
	.player b {
		font-size: 1rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.disc {
		flex: none;
		width: 3.5rem;
		height: 3.5rem;
		border-radius: 0.75rem;
		background:
			radial-gradient(circle, #fff 0 5%, #18181b 6% 12%, transparent 13%),
			repeating-radial-gradient(circle, #091447 0 5%, #314cc4 6% 8%);
	}
	.play {
		flex: none;
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 50%;
		background: var(--ink);
		color: var(--paper);
	}
	.play svg {
		width: 1.25rem;
	}
	.progress {
		flex: 1;
		height: 0.25rem;
		border-radius: 1rem;
		background: var(--rule);
	}
	.progress i {
		display: block;
		width: 33%;
		height: 100%;
		border-radius: inherit;
		background: var(--ink);
	}

	.open {
		position: absolute;
		top: 0.5rem;
		right: 0.5rem;
		padding: 0.25rem;
		border-radius: 50%;
		background: #27272a80;
		color: white;
	}
	.open svg {
		width: 1rem;
	}

	.packages {
		gap: 0.5rem;
	}
	.packages svg {
		flex: none;
		width: 1.25rem;
		margin: 0.375rem;
		color: var(--ink);
	}

	.records .head {
		justify-content: space-between;
	}
	.records .head .chip {
		padding: 0.25rem 0.75rem;
		font-size: 0.875rem;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.chips .chip {
		padding-block: 0.25rem;
		font-weight: 400;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
