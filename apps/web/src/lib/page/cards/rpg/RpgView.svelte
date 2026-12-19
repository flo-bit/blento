<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeSrc } from '../../safe.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import type { RpgActorData } from './types.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import SpriteExample from '../apps/SpriteExample.svelte';
	import artwork from './example.png?inline';

	// `data.loaded`: the sprite `load` read (null: none); in the browser only when the render had
	// none.
	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const guest = host.did === 'did:example:atmo-guest';
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.rpgActor(nodeFor('rpgActor', settings, host.did), sources),
		() => guest || data?.loaded !== undefined
	);
	const record = $derived(
		(data?.loaded !== undefined ? data.loaded : live.value) as RpgActorData | undefined
	);
	let broken = $state<string>();
	const actor = $derived.by(() => {
		if (!record?.sprite || !safeSrc(record.url) || record.url === broken) return;
		const { rows, columns, frameWidth, frameHeight } = record.sprite;
		if (![rows, columns, frameWidth, frameHeight].every((n) => Number.isInteger(n) && n > 0))
			return;
		return record;
	});
	let root = $state<HTMLElement>();
	let moving = $state(false);

	let containerWidth = $state(0);
	let containerHeight = $state(0);

	const WALK_IN = 2200;
	const IDLE = 1800;
	const WALK_OUT = 2200;
	const PAUSE = 800;
	const TOTAL = WALK_IN + IDLE + WALK_OUT + PAUSE;
	const FRAME_MS = 180;

	let elapsed = $state(WALK_IN);
	$effect(() => {
		if (!actor || isEditing || !root) return;
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		let visible = false;
		const sync = () => (moving = visible && !document.hidden && !motion.matches);
		const observer = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			sync();
		});
		observer.observe(root);
		motion.addEventListener('change', sync);
		document.addEventListener('visibilitychange', sync);
		return () => {
			observer.disconnect();
			motion.removeEventListener('change', sync);
			document.removeEventListener('visibilitychange', sync);
			moving = false;
		};
	});
	$effect(() => {
		if (!moving) {
			elapsed = WALK_IN;
			return;
		}
		const start = performance.now();
		let frame = requestAnimationFrame(function tick(now) {
			elapsed = WALK_IN + now - start;
			frame = requestAnimationFrame(tick);
		});
		return () => cancelAnimationFrame(frame);
	});

	const cycleT = $derived(elapsed % TOTAL);
	const cycleIndex = $derived(Math.floor(elapsed / TOTAL));
	const phase = $derived.by(() => {
		if (cycleT < WALK_IN) return 'walkIn';
		if (cycleT < WALK_IN + IDLE) return 'idle';
		if (cycleT < WALK_IN + IDLE + WALK_OUT) return 'walkOut';
		return 'pause';
	});

	// Pseudo-random direction per cycle so consecutive loops can flip sides.
	const goingRight = $derived(((cycleIndex * 2654435761) >>> 0) & 1 ? true : false);

	// Integer pixel scale so pixel art stays crisp.
	const spriteScale = $derived(
		actor
			? Math.max(
					1,
					Math.floor(
						Math.min(
							(containerHeight * 0.82) / actor.sprite.frameHeight,
							containerWidth / actor.sprite.frameWidth
						)
					)
				)
			: 1
	);
	const spriteW = $derived(actor ? Number(actor.sprite.frameWidth) * spriteScale : 0);
	const spriteH = $derived(actor ? Number(actor.sprite.frameHeight) * spriteScale : 0);

	// 0 = sprite right edge at container left edge; 1 = sprite left edge at container right edge.
	const travel = $derived(containerWidth + spriteW);
	const x = $derived.by(() => {
		if (!actor) return 0;
		switch (phase) {
			case 'walkIn': {
				const t = (cycleT / WALK_IN) * 0.5;
				return goingRight ? t : 1 - t;
			}
			case 'idle':
				return 0.5;
			case 'walkOut': {
				const t = ((cycleT - WALK_IN - IDLE) / WALK_OUT) * 0.5;
				return goingRight ? 0.5 + t : 0.5 - t;
			}
			default:
				return goingRight ? 1 : 0;
		}
	});
	const translateX = $derived(x * travel - spriteW);

	// Standard 4×3 RPG layout: row 0 down, row 1 left, row 2 right, row 3 up.
	const DOWN_ROW = 0;
	const LEFT_ROW = 1;
	const RIGHT_ROW = 2;
	// 3-frame walk cycle: stand → step → stand → step.
	const WALK_FRAMES = [1, 0, 1, 2];

	const isStill = $derived(phase === 'idle' || phase === 'pause');
	const row = $derived(isStill ? DOWN_ROW : goingRight ? RIGHT_ROW : LEFT_ROW);
	const col = $derived.by(() => {
		if (isStill) return 1;
		const i = Math.floor(cycleT / FRAME_MS) % WALK_FRAMES.length;
		return WALK_FRAMES[i];
	});

	const sheetW = $derived(actor ? Number(actor.sprite.columns) * spriteW : 0);
	const sheetH = $derived(actor ? Number(actor.sprite.rows) * spriteH : 0);
	const bgX = $derived(-col * spriteW);
	const bgY = $derived(-row * spriteH);
</script>

<div
	bind:this={root}
	bind:clientWidth={containerWidth}
	bind:clientHeight={containerHeight}
	class="relative h-full w-full overflow-hidden"
>
	{#if actor}
		<div
			class="absolute bottom-0 overflow-hidden"
			style:transform="translateX({translateX}px)"
			style:width="{spriteW}px"
			style:height="{spriteH}px"
		>
			<img
				alt="RPG character"
				draggable="false"
				class="max-w-none"
				src={safeSrc(actor.url)}
				style:width="{sheetW}px"
				style:height="{sheetH}px"
				style:translate="{bgX}px {bgY}px"
				style:image-rendering="pixelated"
				onerror={() => (broken = actor?.url)}
			/>
		</div>
	{:else if isEditing && ((guest && record === undefined) || record === null)}
		<div class="h-full" data-owner-setup="rpgActor">
			<SpriteExample {artwork} hint="Create a character on rpg.actor" />
		</div>
	{:else if (guest && record === undefined) || record === null}
		<div
			class="flex h-full w-full items-center justify-center p-3 text-center text-sm text-current/80"
		>
			No RPG character yet
		</div>
	{:else}
		<LiveStatus
			pending={record === undefined && live.pending}
			loading="Loading character…"
			unavailable="Character unavailable"
		/>
	{/if}
</div>
