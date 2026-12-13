<script lang="ts">
	import { Button, Icon } from '@atmo-dev/kit';
	import { Move, Shuffle, Undo2 } from '@sketchyicons/svelte';
	import { siBluesky, siInstagram, siYoutube } from 'simple-icons';
	import LiveCard, { cards, type Card } from './LiveCard.svelte';
	import {
		height,
		initial,
		place,
		shuffle,
		tiles,
		titles,
		width,
		type Layout,
		type Tile
	} from './bento.ts';

	type Demo = { name: string; bio: string; card: Card; layout: Layout };
	let site = $state.raw<Demo>({
		name: 'Leo Santos',
		bio: 'Film nerd, dog dad, Lisbon.',
		card: 'Film ratings',
		layout: initial
	});
	let history = $state.raw<Demo[]>([]);
	let picked = $state<Tile>();
	let highlighted = $state<Tile>('live');
	let grid: HTMLDivElement;
	let grab: { tile: Tile; id: number; x: number; y: number; unit: number } | undefined;
	let move = $state.raw<{ tile: Tile; dx: number; dy: number; layout: Layout }>();
	let dragged = false;
	let message = $state('');

	function cancel() {
		grab = undefined;
		move = undefined;
		picked = undefined;
	}
	function change(next: Partial<Demo>, feedback: string) {
		// Blurring a profile input may commit text after a new drag has started.
		if (next.layout || next.card) cancel();
		history = [...history.slice(-29), site];
		site = { ...site, ...next };
		message = feedback;
	}
	function undo() {
		cancel();
		if (!history.length) return;
		site = history[history.length - 1];
		history = history.slice(0, -1);
		message = 'Undid last change.';
	}
	function edit(field: 'name' | 'bio', input: HTMLInputElement) {
		const value = input.value.trim() || site[field];
		input.value = value;
		if (value !== site[field]) change({ [field]: value }, 'Profile updated.');
	}
	function start(e: PointerEvent, tile: Tile) {
		if (!e.isPrimary || e.button !== 0 || grab) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		dragged = false;
		grab = { tile, id: e.pointerId, x: e.clientX, y: e.clientY, unit: grid.clientWidth * 0.256 };
	}
	function drag(e: PointerEvent) {
		if (grab?.id !== e.pointerId) return;
		const { tile, x, y, unit } = grab;
		const dx = e.clientX - x,
			dy = e.clientY - y;
		if (!dragged && Math.hypot(dx, dy) < 5) return;
		dragged = true;
		picked = undefined;
		highlighted = tile;
		const cell = site.layout[tile];
		const layout = place(
			site.layout,
			tile,
			(cell % 4) + dx / unit,
			Math.floor(cell / 4) + dy / unit
		);
		move = { tile, dx, dy, layout };
	}
	function commit(tile: Tile, layout: Layout) {
		highlighted = tile;
		if (layout === site.layout) return cancel();
		change(
			{ layout },
			`Moved ${titles[tile]} to row ${Math.floor(layout[tile] / 4) + 1}, column ${(layout[tile] % 4) + 1}.`
		);
	}
	function finish(e: PointerEvent) {
		if (grab?.id !== e.pointerId) return;
		grab = undefined;
		if (!move) return;
		const { left, top, right, bottom } = grid.getBoundingClientRect();
		if (
			e.type === 'pointerup' &&
			e.clientX >= left &&
			e.clientX <= right &&
			e.clientY >= top &&
			e.clientY <= bottom
		)
			commit(move.tile, move.layout);
		else cancel();
	}
	function tap(tile: Tile) {
		if (picked && picked !== tile) {
			const cell = site.layout[tile];
			commit(picked, place(site.layout, picked, cell % 4, Math.floor(cell / 4)));
		} else {
			highlighted = tile;
			picked = picked ? undefined : tile;
			message = picked ? 'Choose a destination card.' : '';
		}
	}
	function key(e: KeyboardEvent, tile: Tile) {
		const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
		const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
		if (!(dx || dy) || grab) return;
		e.preventDefault();
		const cell = site.layout[tile];
		for (const step of [1, 2]) {
			const next = place(
				site.layout,
				tile,
				(cell % 4) + dx * step,
				Math.floor(cell / 4) + dy * step
			);
			if (next !== site.layout) {
				commit(tile, next);
				break;
			}
		}
	}
</script>

<svelte:window
	onblur={cancel}
	onkeydown={(e) => {
		if (e.key === 'Escape' && (grab || picked)) cancel();
	}}
/>

{#snippet field(key: 'name' | 'bio', label: string)}
	<input
		class={key}
		aria-label={label}
		value={site[key]}
		maxlength={key === 'name' ? 32 : 64}
		autocomplete="off"
		onfocus={cancel}
		onblur={(e) => edit(key, e.currentTarget)}
		onkeydown={(e) => {
			if (e.isComposing) return;
			if (e.key === 'Escape') e.currentTarget.value = site[key];
			if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
		}}
	/>
{/snippet}

<section class="studio">
	<div class="wrap lab">
		<div class="copy">
			<h2>Edit right on <em>the page.</em></h2>
			<p>Try it here. Edit the name and bio, then drag the cards or tap two to rearrange them.</p>
			<fieldset>
				<legend>Choose a live card</legend>
				<div class="options">
					{#each cards as choice (choice)}
						<Button
							variant="ghost"
							aria-pressed={choice === site.card}
							class="option rounded-full"
							onclick={() => {
								highlighted = 'live';
								if (choice === site.card) cancel();
								else change({ card: choice }, `Showing ${choice}.`);
							}}
						>
							{choice}
						</Button>
					{/each}
				</div>
			</fieldset>
		</div>
		<div class="workspace">
			<div class="bento" role="region" aria-label="Example website editor">
				<div class="profile">
					<img
						class="rounded-full"
						src="/home/leo.webp"
						width="220"
						height="220"
						alt=""
						loading="lazy"
					/>
					<div class="identity">
						{@render field('name', 'Example name')}
						{@render field('bio', 'Example bio')}
					</div>
					<div class="icons">
						{#each [siBluesky, siInstagram, siYoutube] as logo (logo.title)}
							<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
								<path d={logo.path} />
							</svg>
						{/each}
					</div>
				</div>
				<div class="tiles" bind:this={grid} class:moving={move}>
					{#if move}
						{@const cell = move.layout[move.tile]}
						<div
							class="target"
							style:--col={cell % 4}
							style:--row={Math.floor(cell / 4)}
							style:--w={width(move.tile)}
							style:--h={height(move.tile)}
						></div>
					{/if}
					{#each tiles as name (name)}
						{@const lifted = move?.tile === name}
						{@const cell = move && !lifted ? move.layout[name] : site.layout[name]}
						<div
							class="tile"
							class:lifted
							class:active={highlighted === name}
							class:picked={picked === name}
							style:--col={cell % 4}
							style:--row={Math.floor(cell / 4)}
							style:--w={width(name)}
							style:--h={height(name)}
							style:translate={lifted && move ? `${move.dx}px ${move.dy}px` : undefined}
						>
							<div class="face {name}">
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
										/>
										<g fill="none" stroke="white" stroke-width="3">
											<path
												d="M-5 30 40 22 62 40 105 30M28-5 40 22 34 55 44 105M62 40 70 105M-5 50 34 55 62 40M-2 2L58 17L70-5M55 18L96 62M18 22L5 75M88 0L74 55L62 60M15 22L57 68"
											/>
										</g>
										<path
											fill="#fa3864"
											d="M50 20a12 12 0 0 0-12 12c0 10 12 22 12 22s12-12 12-22a12 12 0 0 0-12-12Z"
										/><circle cx="50" cy="32" r="4" fill="white" />
									</svg><span>Lisbon</span>
								{:else if name === 'dog'}<img
										src="/home/corgi.webp"
										alt="A corgi puppy"
										loading="lazy"
									/>
								{:else if name === 'music'}<div class="disc"></div>
									<div><b>Side A</b><br />Tide Pools</div>
									<div class="bars" aria-hidden="true">ııılı</div>
								{:else if name === 'live'}{#key site.card}<div class="insert">
											<LiveCard card={site.card} author={site.name} />
										</div>{/key}
								{:else}<span>↗</span><b>My short films</b><small>Watch on Vimeo</small>{/if}
							</div>
							<button
								class="grip"
								type="button"
								aria-label="Move {titles[name]}"
								aria-pressed={picked === name}
								aria-describedby="move-instructions"
								onpointerdown={(e) => start(e, name)}
								onpointermove={drag}
								onpointerup={finish}
								onpointercancel={finish}
								onlostpointercapture={finish}
								onkeydown={(e) => key(e, name)}
								onclick={(e) => {
									if (!dragged || !e.detail) tap(name);
								}}
							>
								<span class="handle"><Icon img={Move} size={19} /></span>
							</button>
						</div>
					{/each}
				</div>
			</div>
			<div class="actions">
				{#if picked}
					<span>Pick a spot</span><Button variant="ghost" class="rounded-full" onclick={cancel}>
						Cancel
					</Button>
				{:else}
					<Button
						variant="ghost"
						disabled={!history.length}
						class="gap-2 rounded-full"
						onclick={undo}
					>
						<Icon img={Undo2} size={17} />Undo
					</Button>
					<Button
						variant="ghost"
						class="gap-2 rounded-full"
						onclick={() => change({ layout: shuffle(site.layout) }, 'Shuffled layout.')}
					>
						<Icon img={Shuffle} size={17} />Shuffle layout
					</Button>
				{/if}
			</div>
			<span id="move-instructions" class="sr-only">
				Drag, use arrow keys, or select a card and then its destination. Escape cancels.
			</span>
			<span class="sr-only" aria-live="polite">{message}</span>
		</div>
	</div>
</section>

<style>
	.studio {
		margin-top: clamp(4rem, 7vw, 7rem);
		padding-block: clamp(4rem, 7vw, 7.5rem);
		background-color: color-mix(in srgb, var(--ink) 4%, var(--paper));
		background-image: radial-gradient(
			color-mix(in srgb, var(--ink) 15%, transparent) 1px,
			transparent 1px
		);
		background-size: 22px 22px;
	}
	.lab {
		display: grid;
		grid-template-columns: 39% 54%;
		justify-content: space-between;
		align-items: center;
	}
	.copy p {
		font-size: clamp(1rem, 1.42vw, 1.23rem);
		line-height: 1.55;
		letter-spacing: -0.02em;
		color: var(--dim);
		margin-top: 1.6rem;
		max-width: 22rem;
		text-wrap: pretty;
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
	.actions {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		width: fit-content;
		font-size: 0.92rem;
		margin: 1.45rem auto 0;
		padding: 0.2rem;
		background: var(--paper);
		border: 1px solid var(--rule);
		border-radius: 2rem;
		box-shadow: 0 3px 8px #1818360a;
	}
	.actions span {
		padding-inline: 1rem;
		color: var(--ink);
		font-weight: 550;
	}
	.bento {
		container-type: inline-size;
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
		margin-bottom: 5cqw;
	}
	.identity {
		flex: 1;
		min-width: 0;
	}
	input {
		display: block;
		width: 100%;
		min-width: 0;
		text-overflow: ellipsis;
		padding: 0;
		border: 0;
		appearance: none;
		background: transparent;
		color: inherit;
		border-radius: 1cqw;
		font-size: max(11px, 3.1cqw);
		letter-spacing: -0.02em;
		line-height: 1.4;
	}
	input:hover,
	input:focus {
		background: white;
		box-shadow: 0 0 0 0.6cqw white;
	}
	input:focus {
		outline: 2px solid #4256fb;
		outline-offset: 0.65cqw;
	}
	.name {
		font-size: max(18px, 5.7cqw);
		line-height: 1.2;
		letter-spacing: -0.055em;
		font-weight: 700;
		margin-bottom: 1cqw;
	}
	.profile > img {
		height: auto;
		width: 15.5cqw;
	}
	.icons {
		gap: 3.3cqw;
	}
	.icons svg {
		width: 4.7cqw;
	}
	.tiles {
		position: relative;
		user-select: none;
		--unit: 25.6cqw;
		height: 74.4cqw;
	}
	.tile,
	.target {
		position: absolute;
		left: calc(var(--col) * var(--unit));
		top: calc(var(--row) * var(--unit));
		width: calc(var(--w) * var(--unit) - 2.4cqw);
		height: calc(var(--h) * var(--unit) - 2.4cqw);
		border-radius: 3.6cqw;
	}
	.face {
		border-radius: inherit;
		overflow: hidden;
		width: 100%;
		height: 100%;
		background: white;
		box-shadow: 0 2px 6px #1503220a;
	}
	.face > img {
		width: 100%;
		height: 100%;
		object-fit: cover;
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
	.target {
		outline: 2px dashed #3249e9;
		outline-offset: 2px;
		background: #3249e921;
	}
	.grip {
		cursor: grab;
		position: absolute;
		inset: 0;
		touch-action: pan-y pinch-zoom;
		border-radius: inherit;
	}
	.handle {
		position: absolute;
		display: grid;
		place-items: center;
		right: 0;
		top: 0;
		width: clamp(26px, 6cqw, 38px);
		aspect-ratio: 1;
		transform: translate(38%, -38%);
		color: white;
		background: #3249e9;
		border-radius: 50%;
		box-shadow: 0 2px 6px #17172a33;
		touch-action: none;
		visibility: hidden;
	}
	.active,
	.picked,
	.tile:focus-within {
		z-index: 2;
	}
	.active .grip,
	.grip:focus-visible {
		outline: 2px solid #4256fb;
		outline-offset: 2px;
		touch-action: none;
	}
	.active .handle,
	.grip:focus-visible .handle {
		visibility: visible;
	}
	.picked .face {
		opacity: 0.7;
	}
	.lifted {
		z-index: 4;
		box-shadow: 0 12px 30px #15163744;
	}
	.lifted .grip {
		cursor: grabbing;
	}
	.insert {
		height: 100%;
	}
	@media (hover: hover) {
		.tiles:not(.moving) .grip:hover {
			outline: 2px solid #4256fb;
			outline-offset: 2px;
		}
		.tiles:not(.moving) .grip:hover .handle {
			visibility: visible;
		}
		.tiles:has(.grip:hover) .active:not(.picked) .grip:not(:hover) {
			outline: none;
		}
		.tiles:has(.grip:hover) .active:not(.picked) .grip:not(:hover) .handle {
			visibility: hidden;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.tile:not(.lifted) {
			transition:
				left 200ms ease,
				top 200ms ease,
				translate 200ms ease;
		}
		.insert {
			animation: appear 220ms ease-out;
		}
		@keyframes appear {
			from {
				opacity: 0;
				transform: translateY(-8%);
			}
		}
	}
	@container (max-width: 345px) {
		.icons {
			display: none;
		}
		.profile {
			gap: 4cqw;
		}
		input {
			line-height: 1.9;
		}
		.name {
			line-height: 1.5;
			margin-bottom: 0.3rem;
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
		.actions {
			margin-top: 1.2rem;
		}
	}
</style>
