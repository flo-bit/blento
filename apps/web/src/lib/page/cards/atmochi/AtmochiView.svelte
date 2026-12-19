<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { Modal } from '@atmo-dev/kit';
	import { onDestroy, onMount } from 'svelte';
	import LiveStatus from '../LiveStatus.svelte';
	import SpriteExample from '../apps/SpriteExample.svelte';
	import artwork from './example.png?inline';
	import { SvelteSet } from 'svelte/reactivity';
	import { getPageHost, type CardData } from '../../context.ts';
	import { cssUrl, safeHref } from '../../safe.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import {
		ATMOCHI,
		checkedPet,
		frameOf,
		petAge,
		petScale,
		roomUrl,
		type AtmochiPetData,
		type Facing
	} from './pet.ts';

	// The owner's Atmochi pet (https://atmochi.pet, by Ari Gonzalez), drawn from the sprite sheet
	// they chose to share in their pet record. `data.loaded`: what `load` kept of the record (null:
	// no pet); read in the browser only when the render had none. Everything here is local to the
	// card: a tap makes hearts and writes nothing.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const guest = host.did === 'did:example:atmo-guest';
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.atmochiPet(nodeFor('atmochiPet', settings, host.did), sources),
		() => guest || data?.loaded !== undefined
	);
	const loaded = $derived(data?.loaded !== undefined || !live.pending);
	const record = $derived(data?.loaded !== undefined ? data.loaded : live.value);
	const pet = $derived<AtmochiPetData>(checkedPet(record));

	let width = $state(0);
	let height = $state(0);
	let root = $state<HTMLElement>();
	let broken = $state<string>();
	const sheet = $derived(pet?.sheet && pet.sheet.url !== broken ? pet.sheet : undefined);
	const image = $derived(cssUrl(sheet?.url));
	let verified = $state<string>();

	// Whole-pixel scale, so the art stays crisp at every card size.
	const scale = $derived(sheet ? petScale(sheet, width, height) : 1);
	const spriteW = $derived(sheet ? sheet.frameWidth * scale : 0);
	const spriteH = $derived(sheet ? sheet.frameHeight * scale : 0);
	const tiny = $derived(width < 132 || height < 96);
	const pad = $derived(Math.max(4, Math.round(Math.min(width, height) * 0.06)));
	// Where the sprite's top-left corner may be: the floor is the lower part of the card.
	const maxX = $derived(Math.max(0, width - spriteW));
	const floor = $derived(Math.max(0, height - spriteH - pad));
	const ceiling = $derived(Math.min(floor, Math.max(30, Math.round(floor - height * 0.3))));
	const roams = $derived(maxX >= spriteW * 0.5);

	// Position as a share of the room, so a resized card keeps the pet in place.
	let px = $state(0.5);
	let py = $state(1);
	let facing = $state<Facing>('down');
	let step = $state<number | null>(null);
	let hop = $state(false);
	let hearts = $state<{ id: number; left: number }[]>([]);
	let said = $state('');
	let reduced = $state(false);
	let open = $state(false);
	let now = $state<number>();
	let trigger = $state<HTMLButtonElement>();

	const x = $derived(Math.min(maxX, Math.round((px * maxX) / scale) * scale));
	const y = $derived(Math.round((ceiling + py * (floor - ceiling)) / scale) * scale);
	const cell = $derived(sheet ? frameOf(sheet, facing, step) : { row: 0, column: 0 });

	// A small repeatable sequence instead of `Math.random`: the same pet wanders the same way.
	let seed = 1;
	function chance() {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	}

	type Mode =
		| { kind: 'idle'; until: number; glance?: number }
		| { kind: 'walk'; tx: number; ty: number }
		| { kind: 'react'; until: number };
	let mode: Mode = { kind: 'idle', until: 900 };
	let clock = 0;
	let walked = 0;
	let nextId = 0;
	const timers = new SvelteSet<ReturnType<typeof setTimeout>>();
	onDestroy(() => timers.forEach((timer) => clearTimeout(timer)));

	function rest(min = 1400, spread = 2200) {
		const until = clock + min + chance() * spread;
		mode = {
			kind: 'idle',
			until,
			glance: chance() < 0.45 ? clock + (until - clock) * 0.5 : undefined
		};
		facing = 'down';
		step = null;
	}

	function advance(dt: number) {
		clock += dt;
		if (mode.kind === 'react') {
			if (clock >= mode.until) {
				hop = false;
				rest(600, 900);
			}
			return;
		}
		if (mode.kind === 'idle') {
			if (mode.glance !== undefined && clock >= mode.glance) {
				// A look to the side, or over the shoulder, then back.
				const turn = chance();
				facing = turn < 0.4 ? 'left' : turn < 0.8 ? 'right' : 'up';
				mode = { kind: 'idle', until: mode.until };
			} else if (clock >= mode.until) {
				if (!roams) return rest();
				mode = { kind: 'walk', tx: chance(), ty: chance() };
				walked = 0;
			}
			return;
		}
		// Sideways first, then towards or away from the viewer, as on an RPG map.
		const speed = Math.max(24, spriteW * 0.55);
		const dx = (mode.tx - px) * maxX;
		const dy = (mode.ty - py) * (floor - ceiling);
		walked += dt;
		step = Math.floor(walked / (sheet?.speed ?? 180));
		if (Math.abs(dx) > 1 && maxX > 0) {
			facing = dx > 0 ? 'right' : 'left';
			const move = Math.min(Math.abs(dx), (speed * dt) / 1000);
			px += (Math.sign(dx) * move) / maxX;
		} else if (Math.abs(dy) > scale * 3 && floor > ceiling) {
			facing = dy > 0 ? 'down' : 'up';
			const move = Math.min(Math.abs(dy), (speed * 0.7 * dt) / 1000);
			py += (Math.sign(dy) * move) / (floor - ceiling);
		} else {
			rest();
		}
	}

	/** A pat: the pet stops, faces you and hearts rise. Nothing is stored or sent. */
	function react() {
		if (!pet) return;
		const id = nextId++;
		hearts = [...hearts.slice(-5), { id, left: 22 + ((id * 37) % 5) * 14 }];
		const timer = setTimeout(() => {
			hearts = hearts.filter((heart) => heart.id !== id);
			timers.delete(timer);
		}, 1300);
		timers.add(timer);
		said = '';
		queueMicrotask(() => (said = `${pet.name} liked that`));
		facing = 'down';
		step = null;
		if (reduced) return;
		hop = true;
		mode = { kind: 'react', until: clock + 700 };
	}

	onMount(() => {
		// eslint-disable-next-line no-restricted-properties -- after mount, in the browser
		now = Date.now();
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		reduced = motion.matches;
		const onMotion = () => (reduced = motion.matches);
		motion.addEventListener('change', onMotion);
		return () => motion.removeEventListener('change', onMotion);
	});

	// The sheet has to be the picture its record describes; anything else is not drawn.
	$effect(() => {
		const current = pet?.sheet;
		if (!current) return;
		const probe = new Image();
		probe.onload = () => {
			if (probe.naturalWidth !== current.width || probe.naturalHeight !== current.height)
				broken = current.url;
			else verified = current.url;
		};
		probe.onerror = () => (broken = current.url);
		probe.src = current.url;
		return () => {
			probe.onload = probe.onerror = null;
		};
	});

	// Walks only while the card is on screen, the tab is visible and motion is welcome.
	let visible = $state(false);
	let shown = $state(true);
	$effect(() => {
		if (!root || editing || !sheet) return;
		const observer = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
		observer.observe(root);
		const onShown = () => (shown = !document.hidden);
		onShown();
		document.addEventListener('visibilitychange', onShown);
		return () => {
			observer.disconnect();
			document.removeEventListener('visibilitychange', onShown);
		};
	});
	const running = $derived(
		!editing &&
			!!sheet &&
			verified === sheet.url &&
			visible &&
			shown &&
			!reduced &&
			!open &&
			width > 0
	);
	$effect(() => {
		if (!running) {
			if (reduced) {
				facing = 'down';
				step = null;
				hop = false;
			}
			return;
		}
		seed = Array.from(pet?.name ?? '').reduce((sum, char) => sum + char.codePointAt(0)!, 7) >>> 0;
		let last: number | undefined;
		let frame = requestAnimationFrame(function tick(time) {
			advance(last === undefined ? 0 : Math.min(100, time - last));
			last = time;
			frame = requestAnimationFrame(tick);
		});
		return () => cancelAnimationFrame(frame);
	});

	const age = $derived(now === undefined ? undefined : petAge(pet?.hatchedAt, now));
	const hatched = $derived(
		pet?.hatchedAt && age
			? new Date(pet.hatchedAt).toLocaleDateString(undefined, { dateStyle: 'long' })
			: undefined
	);
	const room = $derived(roomUrl(host.handle));
	const owner = $derived(editing || !!host.canEdit?.() || !!host.isOwner?.());
	const quiet = 'text-base-600 dark:text-base-400 accent:text-base-800';
	const strong = 'text-base-900 dark:text-base-50 accent:text-base-950';
</script>

<div
	bind:this={root}
	inert={editing}
	bind:clientWidth={width}
	bind:clientHeight={height}
	class="pet relative h-full w-full overflow-hidden select-none"
	data-atmochi={sheet ? 'sprite' : pet ? 'name' : loaded ? 'none' : 'loading'}
>
	{#if pet && sheet}
		<button
			type="button"
			class="sprite"
			class:hop
			aria-label="Pet {pet.name}"
			data-facing={facing}
			data-walking={step !== null}
			onclick={react}
			style:width="{spriteW}px"
			style:height="{spriteH}px"
			style:translate="{x}px {y}px"
			style:visibility={width && verified === sheet.url ? 'visible' : 'hidden'}
		>
			<span class="shadow" aria-hidden="true"></span>
			<span
				class="frame"
				aria-hidden="true"
				style:background-image={image}
				style:background-size="{sheet.width * scale}px {sheet.height * scale}px"
				style:background-position="{-cell.column * spriteW}px {-cell.row * spriteH}px"
			></span>
			{#each hearts as heart (heart.id)}
				<svg
					class="heart text-accent-500 dark:text-accent-400 accent:text-base-950"
					class:still={reduced}
					viewBox="0 0 7 6"
					aria-hidden="true"
					style:left="{Math.round(heart.left)}%"
					style:width="{Math.max(10, Math.min(28, scale * 7))}px"
				>
					<path
						fill="currentColor"
						d="M1 0h2v1h1V0h2v1h1v2H6v1H5v1H4v1H3V5H2V4H1V3H0V1h1z"
						shape-rendering="crispEdges"
					/>
				</svg>
			{/each}
		</button>
		<button
			type="button"
			bind:this={trigger}
			class={['about', strong]}
			aria-label="About {pet.name}"
			aria-haspopup="dialog"
			onclick={() => (open = true)}
		>
			{#if !tiny}<span class="truncate">{pet.name}</span>{/if}
			<svg viewBox="0 0 16 16" class="size-3.5 shrink-0" aria-hidden="true">
				<circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.5" />
				<path
					d="M8 7.25v4M8 4.6v.4"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
				/>
			</svg>
		</button>
	{:else if pet}
		<div class="flex h-full w-full flex-col items-center justify-center gap-1 p-3 text-center">
			<button
				type="button"
				bind:this={trigger}
				class={[
					'min-h-6 max-w-full cursor-pointer truncate rounded-md font-semibold hover:underline focus-visible:underline',
					strong
				]}
				class:text-lg={!tiny}
				class:text-sm={tiny}
				aria-haspopup="dialog"
				onclick={() => (open = true)}
			>
				{pet.name}
			</button>
			{#if owner}
				<p class={['line-clamp-3 max-w-[22rem] text-xs', quiet]}>
					In Atmochi’s Share menu, pick rpg.actor and share the sprite.
				</p>
			{:else}
				<p class={['text-xs', quiet]}>Atmochi pet</p>
			{/if}
		</div>
	{:else if editing && ((guest && record === undefined) || record === null)}
		<div class="h-full" data-owner-setup="atmochiPet">
			<SpriteExample {artwork} pet hint="Hatch a pet on Atmochi" />
		</div>
	{:else if record !== null && (!guest || record !== undefined)}
		<LiveStatus pending={!loaded} loading="Loading pet…" unavailable="Pet unavailable" />
	{:else}
		<div
			class={[
				'flex h-full w-full items-center justify-center p-3 text-center',
				tiny ? 'text-xs' : 'text-sm',
				quiet
			]}
		>
			{#if owner}
				<a class="underline" href={safeHref(ATMOCHI)} target="_blank" rel="noopener noreferrer">
					Hatch a pet on Atmochi
				</a>
			{:else}
				No Atmochi pet yet
			{/if}
		</div>
	{/if}
	<span class="sr-only" aria-live="polite">{said}</span>
</div>

{#if pet}
	<Modal
		bind:open
		title={pet.name}
		aria-describedby={undefined}
		class="max-w-xs"
		onCloseAutoFocus={(event) => {
			event.preventDefault();
			trigger?.focus({ preventScroll: true });
		}}
	>
		<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
			{#if age}
				<dt class="text-base-600 dark:text-base-400">Age</dt>
				<dd>{age}</dd>
			{/if}
			{#if hatched}
				<dt class="text-base-600 dark:text-base-400">Hatched</dt>
				<dd>{hatched}</dd>
			{/if}
			{#if pet.form}
				<dt class="text-base-600 dark:text-base-400">Form</dt>
				<dd>{pet.form}</dd>
			{/if}
		</dl>
		<a
			class="text-accent-700 dark:text-accent-300 mt-4 inline-flex min-h-6 items-center gap-1 text-sm font-semibold"
			href={safeHref(room ?? ATMOCHI)}
			target="_blank"
			rel="noopener noreferrer"
		>
			{room ? 'Visit room' : 'Atmochi'}
			<span aria-hidden="true">↗</span>
		</a>
	</Modal>
{/if}

<style>
	.sprite {
		position: absolute;
		top: 0;
		left: 0;
		padding: 0;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		border-radius: 0.5rem;
	}
	.sprite:focus-visible,
	.about:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
	.frame {
		position: absolute;
		inset: 0;
		background-repeat: no-repeat;
		image-rendering: pixelated;
	}
	.shadow {
		position: absolute;
		left: 18%;
		right: 18%;
		bottom: -3%;
		height: 12%;
		border-radius: 50%;
		background: currentColor;
		opacity: 0.12;
	}
	.hop .frame {
		animation: hop 0.35s steps(4, end) 2;
	}
	.hop .shadow {
		animation: squash 0.35s steps(4, end) 2;
	}
	.heart {
		position: absolute;
		bottom: 88%;
		pointer-events: none;
		animation: rise 1.2s steps(12, end) forwards;
	}
	.heart.still {
		animation: glow 1.2s ease-out forwards;
	}
	.about {
		position: absolute;
		top: 0.375rem;
		left: 0.375rem;
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		max-width: calc(100% - 0.75rem);
		min-height: 1.5rem;
		padding: 0.125rem 0.4rem;
		border-radius: 999px;
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1rem;
		cursor: pointer;
		background: color-mix(in srgb, currentColor 8%, transparent);
	}
	.about:hover {
		background: color-mix(in srgb, currentColor 16%, transparent);
	}
	/* A comfortable target for a finger without a larger chip. */
	.about::after {
		content: '';
		position: absolute;
		inset: -0.25rem;
	}
	@keyframes hop {
		50% {
			transform: translateY(-14%);
		}
	}
	@keyframes squash {
		50% {
			transform: scaleX(0.75);
		}
	}
	@keyframes rise {
		0% {
			opacity: 0;
			transform: translateY(40%);
		}
		20% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: translateY(-160%);
		}
	}
	@keyframes glow {
		0%,
		100% {
			opacity: 0;
		}
		20%,
		70% {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.hop .frame,
		.hop .shadow {
			animation: none;
		}
		.heart {
			animation: glow 1.2s ease-out forwards;
		}
	}
</style>
