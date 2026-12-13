<script lang="ts">
	import { flip } from 'svelte/animate';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Button } from '@atmo-dev/kit';
	import { siBluesky, siInstagram, siYoutube } from 'simple-icons';
	import LiveCard, { cards, type Card } from './LiveCard.svelte';
	let card = $state<Card>('Film ratings');
	// Each possible drop position has a complete layout, in reading order.
	// The big illustration spans two rows, the dog and map share a slot.
	const layouts = [
		['live', 'tram', 'dog', 'map', 'link', 'music'],
		['music', 'live', 'tram', 'link', 'dog', 'map'],
		['map', 'dog', 'music', 'live', 'tram', 'link'],
		['tram', 'map', 'dog', 'live', 'music', 'link'],
		['map', 'dog', 'link', 'music', 'tram', 'live'],
		['music', 'link', 'tram', 'dog', 'map', 'live']
	];
	let layout = $state(3);
	let grid: HTMLDivElement;
	let grab: { id: number; x: number; y: number; bounds: DOMRect } | undefined;
	let move = $state<{ x: number; y: number; slot: number }>();
	let dragged = false;
	function start(e: PointerEvent & { currentTarget: HTMLButtonElement }) {
		if (!e.isPrimary || e.button !== 0) return;
		e.currentTarget.setPointerCapture(e.pointerId);
		dragged = false;
		grab = { id: e.pointerId, x: e.clientX, y: e.clientY, bounds: grid.getBoundingClientRect() };
	}
	function drag(e: PointerEvent) {
		if (grab?.id !== e.pointerId) return;
		const { bounds } = grab;
		const x = e.clientX - grab.x,
			y = e.clientY - grab.y;
		if (!dragged && Math.hypot(x, y) < 5) return;
		dragged = true;
		const col = e.clientX < bounds.left + bounds.width / 2 ? 0 : 1;
		const row = Math.max(
			0,
			Math.min(2, Math.floor(((e.clientY - bounds.top) * 3) / bounds.height))
		);
		move = { x, y, slot: row * 2 + col };
	}
	function finish(e: PointerEvent) {
		if (grab?.id !== e.pointerId) return;
		if (move && e.type === 'pointerup') layout = move.slot;
		move = undefined;
		grab = undefined;
	}
	function shuffle() {
		layout = (layout + layouts.length - 1) % layouts.length;
	}
</script>

<section class="studio">
	<div class="wrap lab">
		<div class="copy">
			<h2>Put the pieces <em>together.</em></h2>
			<p>
				Start with the classic Blento grid. Arrange your photos, music and links, then add a live
				card that updates itself.
			</p>
			<fieldset>
				<legend>Try a live card, then drag it on the grid.</legend>
				<div class="options">
					{#each cards as choice (choice)}
						<Button
							variant="ghost"
							aria-pressed={choice === card}
							class="option rounded-full"
							onclick={() => (card = choice)}
						>
							{choice}
						</Button>
					{/each}
				</div>
			</fieldset>
		</div>
		<div class="workspace">
			<div class="bento" role="region" aria-label="Leo’s example website">
				<div class="profile">
					<img
						class="rounded-full"
						src="/home/leo.webp"
						width="220"
						height="220"
						alt=""
						loading="lazy"
					/>
					<div>
						<b>Leo Santos</b>
						<div>Film nerd, dog dad, Lisbon.</div>
					</div>
					<div class="icons">
						{#each [siBluesky, siInstagram, siYoutube] as logo (logo.title)}<svg
								viewBox="0 0 24 24"
								fill="currentColor"
							>
								<path d={logo.path} />
							</svg>{/each}
					</div>
				</div>
				<div
					class="tiles"
					bind:this={grid}
					class:moving={move}
					style:--x="{move?.x ?? 0}px"
					style:--y="{move?.y ?? 0}px"
				>
					{#if move}<div
							class="target"
							style:grid-column="{(move.slot % 2) * 2 + 1} / span 2"
							style:grid-row="{Math.floor(move.slot / 2) + 1} / span 1"
						></div>{/if}
					{#each layouts[layout] as name (name)}
						<div
							class="tile {name}"
							animate:flip={{ duration: prefersReducedMotion.current ? 0 : 450 }}
						>
							{#if name === 'tram'}<img
									src="/home/lisbon.webp"
									alt="A yellow tram on a narrow Lisbon street"
									loading="lazy"
								/>
							{:else if name === 'map'}
								<svg viewBox="0 0 100 100" aria-hidden="true">
									<rect width="100" height="100" fill="#ebe7e0" /><path
										fill="#a5d4fb"
										d="M-5 80Q24 65 50 72T105 50V105H-5Z"
									/><g fill="none" stroke="white" stroke-width="3">
										<path
											d="M-5 30 40 22 62 40 105 30M28-5 40 22 34 55 44 105M62 40 70 105M-5 50 34 55 62 40M-2 2L58 17L70-5M55 18L96 62M18 22L5 75M88 0L74 55L62 60M15 22L57 68"
										/>
									</g><path
										fill="#fa3864"
										d="M50 20a12 12 0 0 0-12 12c0 10 12 22 12 22s12-12 12-22a12 12 0 0 0-12-12Z"
									/><circle cx="50" cy="32" r="4" fill="white" />
								</svg>
								<span>Lisbon</span>
							{:else if name === 'dog'}<img
									src="/home/corgi.webp"
									alt="Leo’s corgi"
									loading="lazy"
								/>
							{:else if name === 'music'}<div class="disc"></div>
								<div><b>Side A</b><br />Tide Pools</div>
								<div class="bars" aria-hidden="true">ııılı</div>
							{:else if name === 'live'}{#key card}<div class="insert" aria-live="polite">
										<LiveCard {card} />
									</div>{/key}
								<button
									class="grip"
									type="button"
									aria-label="Move live card"
									title="Drag or click to move"
									onpointerdown={start}
									onpointermove={drag}
									onpointerup={finish}
									onpointercancel={finish}
									onlostpointercapture={finish}
									onclick={(e) => {
										if (!dragged || !e.detail) shuffle();
									}}
								>
									<svg
										viewBox="0 0 24 24"
										aria-hidden="true"
										fill="none"
										stroke="white"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
									>
										<path
											d="M12 2V22M2 12H22M9 5L12 2L15 5M9 19L12 22L15 19M5 9L2 12L5 15M19 9L22 12L19 15"
										/>
									</svg>
								</button>
							{:else}<span>↗</span><b>My short films</b><small>Watch on Vimeo</small>
							{/if}
						</div>
					{/each}
				</div>
			</div>
			<Button class="shuffle gap-2 rounded-full px-5 text-sm" variant="secondary" onclick={shuffle}>
				<svg
					width="17"
					height="17"
					aria-hidden="true"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-linecap="round"
					stroke-linejoin="round"
					stroke-width="2"
				>
					<path
						d="M2 5h3c6 0 7 14 13 14h4m-4-4 4 4-4 4M2 19h3q2 0 4-3m4-8q2-3 5-3h4m-4-4 4 4-4 4"
					/>
				</svg>Shuffle layout
			</Button>
			<span class="sr-only" aria-live="polite">
				Layout {layout + 1} of {layouts.length}. {card} selected.
			</span>
		</div>
	</div>
</section>

<style>
	.studio {
		margin-top: clamp(3rem, 5vw, 5rem);
		padding-block: clamp(4rem, 7vw, 7.5rem);
		background-color: color-mix(in srgb, var(--ink) 5%, var(--paper));
		background-image: radial-gradient(
			color-mix(in srgb, var(--ink) 15%, transparent) 1px,
			transparent 1px
		);
		background-size: 22px 22px;
	}
	.lab {
		display: grid;
		grid-template-columns: 40% 53%;
		justify-content: space-between;
		align-items: center;
	}
	.copy p {
		font-size: clamp(1rem, 1.42vw, 1.23rem);
		line-height: 1.55;
		letter-spacing: -0.02em;
		color: var(--dim);
		margin-top: 1.6rem;
		max-width: 23rem;
	}
	fieldset {
		margin-top: 2.4rem;
		min-width: 0;
	}
	legend {
		font-size: 1.02rem;
		font-weight: 600;
		letter-spacing: -0.025em;
	}
	.options {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
		margin-top: 0.85rem;
	}
	.options :global(.option) {
		border: 1px solid var(--rule);
		background: var(--paper);
		color: inherit;
		font-size: 0.92rem;
		padding-inline: 0.96rem;
	}
	.options :global(.option:hover) {
		border-color: var(--ink);
	}
	.options :global(.option[aria-pressed='true']) {
		background: #3249e9;
		border-color: #3249e9;
		color: white;
	}
	.workspace {
		text-align: center;
	}
	.workspace :global(.shuffle) {
		margin-top: 1.6rem;
		box-shadow: 0 3px 6px #0001;
	}
	.bento {
		container-type: inline-size;
		text-align: left;
		background: #fff2f5;
		color: #201d27;
		border-radius: clamp(1rem, 2vw, 2rem);
		padding: 6%;
		box-shadow:
			0 25px 55px -22px #29194142,
			inset 0 0 0 1px #0001;
	}
	.profile,
	.icons,
	.music {
		display: flex;
		align-items: center;
		gap: 3cqw;
	}
	.profile {
		font-size: 3.1cqw;
		font-weight: 480;
		letter-spacing: -0.02em;
		margin-bottom: 5cqw;
	}
	.profile b {
		font-size: 5.7cqw;
		line-height: 1.2;
		letter-spacing: -0.055em;
	}
	.profile > img {
		height: auto;
		width: 15.5cqw;
	}
	.icons {
		margin-left: auto;
		gap: 3.3cqw;
	}
	.icons svg {
		width: 4.7cqw;
	}
	.tiles {
		position: relative;
		user-select: none;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		grid-auto-rows: 23.2cqw;
		gap: 2.4cqw;
	}
	.tile {
		position: relative;
		overflow: hidden;
		border-radius: 3.6cqw;
		background: white;
		grid-column: span 2;
		box-shadow: 0 2px 6px #1503220a;
	}
	.tile img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.tram {
		grid-row: span 2;
	}
	.map,
	.dog {
		grid-column: span 1;
	}
	.map span {
		position: absolute;
		bottom: 2cqw;
		left: 2cqw;
		background: #fffd;
		padding: 0.4cqw 1.7cqw;
		font-size: 2.6cqw;
		border-radius: 1.3cqw;
		font-weight: 680;
	}
	.music {
		background: #221936;
		color: #ffddf7;
		font-size: 2.7cqw;
		padding: 3cqw;
		line-height: 1.25;
	}
	.music b {
		color: #fff;
		font-size: 3.4cqw;
	}
	.disc {
		width: 16cqw;
		height: 16cqw;
		border-radius: 50%;
		background:
			radial-gradient(circle, #24112e 4%, #ffb620 5% 29%, transparent 30%),
			repeating-radial-gradient(circle, #e84741 0 0.45cqw, #fb726f 0.5cqw 0.69cqw);
	}
	.bars {
		font-size: 4cqw;
		margin-left: auto;
		letter-spacing: -0.06em;
	}
	.link {
		display: flex;
		flex-direction: column;
		justify-content: center;
		padding: 3.4cqw;
		background: #ffce42;
		letter-spacing: -0.035em;
		font-size: 3.8cqw;
	}
	.link small {
		font-size: 2.9cqw;
	}
	.link span {
		position: absolute;
		right: 2.6cqw;
		top: 1.5cqw;
		font-size: 5cqw;
	}
	.live {
		overflow: visible;
		z-index: 2;
		outline: 2px solid #4256fb;
		outline-offset: 3px;
	}
	.target {
		position: absolute;
		inset: 0;
		outline: 3px dashed #3249e9;
		outline-offset: 3px;
		border-radius: 3.6cqw;
		z-index: 1;
		background: #3249e933;
	}
	.grip {
		cursor: grab;
		position: absolute;
		inset: 0;
		touch-action: none;
		border-radius: inherit;
	}
	.grip svg {
		position: absolute;
		width: clamp(23px, 6.6cqw, 38px);
		right: 0;
		top: 0;
		padding: 1.2cqw;
		transform: translate(48%, -48%);
		background: #3249e9;
		border-radius: 50%;
		box-shadow: 0 2px 6px #17172a33;
	}
	.moving .live {
		translate: var(--x) var(--y);
		box-shadow: 0 10px 24px #15163744;
	}
	.moving .grip {
		cursor: grabbing;
	}
	.insert {
		overflow: hidden;
		border-radius: inherit;
		height: 100%;
	}
	@media (prefers-reduced-motion: no-preference) {
		.insert {
			animation: place 0.37s ease-out;
		}
		@keyframes place {
			from {
				transform: translateY(-40%) rotate(5deg);
				opacity: 0;
			}
		}
	}
	@media (max-width: 980px) {
		.lab {
			grid-template-columns: 100%;
			max-width: 34rem;
			gap: 2rem;
		}
		.copy p {
			max-width: none;
			margin-top: 1rem;
		}
		fieldset {
			margin-top: 1.5rem;
		}
		.options {
			gap: 0.4rem;
		}
		.options :global(.option) {
			font-size: clamp(0.765rem, 3.55vw, 0.92rem);
			padding-inline: clamp(0.45rem, 2.4vw, 0.95rem);
		}
		.workspace :global(.shuffle) {
			margin-top: 1.2rem;
		}
	}
</style>
