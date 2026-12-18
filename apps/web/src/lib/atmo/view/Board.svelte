<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Button, Icon } from '@atmo-dev/kit';
	import Locate from '@sketchyicons/svelte/icons/locate';
	import Minus from '@sketchyicons/svelte/icons/minus';
	import Plus from '@sketchyicons/svelte/icons/plus';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import {
		CELL,
		COLS,
		coreOf,
		createBoard,
		GAP,
		home,
		mod,
		mountedArea,
		pan,
		ROWS,
		PEEK,
		START_ZOOM,
		touches,
		viewOf,
		zoomAt,
		type Camera,
		type Rect
	} from '#lib/page/board.ts';
	import type { Grid, Leaf } from '#lib/page/types.ts';
	import Body from './Body.svelte';

	// A Cards grid as an endless board (`lib/page/board.ts`). Only the cards around the view exist.
	// New cards or colors change the board, never the camera.
	let { node }: { node: Grid; solo?: boolean } = $props();

	const cardsIn = $derived(createBoard(node.children));
	const core = $derived(coreOf(node.children));
	/** The card with the placement's own id: the same card can lie in several places. */
	const itemAt = (id: string, { item }: Leaf) => (id === item.id ? item : { ...item, id });
	/** A drawing straight on the desk is in the palette's second ink, one on accent paper in its own. */
	const inkOf = ({ item }: Leaf) =>
		item.cardType !== 'draw'
			? undefined
			: ({ transparent: 'desk-ink', accent: 'paper-ink' } as Record<string, string>)[
					item.color ?? ''
				];
	const keys = $props.id();

	let board = $state<HTMLElement>();
	// Until the board is measured: a laptop's view, placed and scaled by CSS as `home` does.
	let width = $state(1280);
	let height = $state(800);
	let measured = $state(false);
	const size = $derived({ width, height });
	let camera = $state.raw<Camera>(
		untrack(() => ({ x: (core.left + core.right) / 2, y: (core.top + core.bottom) / 2, zoom: 1 }))
	);
	/** The last start shown. While the camera is still there, a turned phone starts afresh. */
	let start: Camera | undefined;

	const area = $derived(Object.values(mountedArea(camera, size)).join());
	const placed = $derived.by(() => {
		const [left, top, right, bottom] = area.split(',').map(Number);
		return cardsIn({ left, top, right, bottom });
	});
	// Cards are placed from a nearby tile's corner, so their coordinates stay small however far out.
	const far = { x: COLS * CELL * 8, y: ROWS * CELL * 8 };
	const originX = $derived(Math.round(camera.x / far.x) * far.x);
	const originY = $derived(Math.round(camera.y / far.y) * far.y);
	const dots = $derived(camera.zoom * CELL * (camera.zoom < 0.7 ? 2 / 3 : 1 / 3));

	// Alone on the screen, the board takes the wheel and every finger. On a page that scrolls, the
	// wheel and an upright swipe are the page's: the board must not hold anyone.
	let alone = $state(false);
	const look = () => (alone = document.documentElement.scrollHeight <= innerHeight + 1);

	onMount(() => {
		camera = start = home(size, core);
		measured = true;
		const observer = new ResizeObserver(look);
		observer.observe(document.body);
		return () => {
			observer.disconnect();
			stop();
		};
	});

	// --- Moving ------------------------------------------------------------------------------------

	let frame = 0;
	let goal: Camera | undefined;
	function stop() {
		cancelAnimationFrame(frame);
		goal = undefined;
	}
	function glide(to: Camera, duration = 260) {
		cancelAnimationFrame(frame);
		if (prefersReducedMotion.current) {
			camera = to;
			return;
		}
		const from = camera;
		goal = to;
		let start: number | undefined;
		const step = (now: number) => {
			start ??= now;
			const t = Math.min(1, (now - start) / duration);
			const eased = 1 - (1 - t) ** 3;
			const mix = (a: number, b: number) => a + (b - a) * eased;
			camera = { x: mix(from.x, to.x), y: mix(from.y, to.y), zoom: mix(from.zoom, to.zoom) };
			if (t < 1) frame = requestAnimationFrame(step);
			else {
				camera = to;
				goal = undefined;
			}
		};
		frame = requestAnimationFrame(step);
	}
	const reset = () => glide((start = home(size, core)), 420);
	const zoomBy = (factor: number) => glide(zoomAt(goal ?? camera, factor, size));

	/** The editor shows a wide page scaled down on a small screen. */
	const scaled = () => board!.getBoundingClientRect().width / width || 1;
	/** A screen point as an offset from the middle of the board. */
	function fromMiddle(x: number, y: number) {
		const box = board!.getBoundingClientRect();
		const by = scaled();
		return { x: (x - box.left - box.width / 2) / by, y: (y - box.top - box.height / 2) / by };
	}

	// --- Pointers: one drags, two pinch. A press that does not move stays the card's own click. -----

	const DRAG = 6;
	// Gesture bookkeeping; nothing is drawn from it.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const pointers = new Map<number, { x: number; y: number }>();
	let dragging = false;
	let moved = false;
	/** Two fingers move in separate events at the same moment, which says nothing about speed. */
	let pinched = false;
	let pressed = { x: 0, y: 0 };
	let speed = { x: 0, y: 0, at: 0 };

	function grip() {
		const [a, b = a] = [...pointers.values()];
		return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) };
	}
	function drag() {
		dragging = moved = true;
		for (const id of pointers.keys()) board?.setPointerCapture(id);
	}
	function onpointerdown(event: PointerEvent) {
		if (event.button !== 0 || pointers.size === 2) return;
		stop();
		settle();
		if (!pointers.size) {
			moved = pinched = false;
			pressed = { x: event.clientX, y: event.clientY };
		}
		speed = { x: 0, y: 0, at: 0 };
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (pointers.size === 2) {
			pinched = true;
			drag();
		}
	}
	function onpointermove(event: PointerEvent) {
		if (!pointers.has(event.pointerId)) return;
		// Released where the board could not see it.
		if (!event.buttons) return release(event);
		const before = grip();
		const point = { x: event.clientX, y: event.clientY };
		if (!dragging) {
			if (Math.hypot(point.x - pressed.x, point.y - pressed.y) < DRAG) return;
			drag();
		}
		pointers.set(event.pointerId, point);
		const after = grip();
		const by = scaled();
		const [dx, dy] = [(after.x - before.x) / by, (after.y - before.y) / by];
		camera = pan(camera, dx, dy);
		if (before.spread && after.spread)
			camera = zoomAt(camera, after.spread / before.spread, size, fromMiddle(after.x, after.y));
		const elapsed = Math.max(1, event.timeStamp - speed.at);
		const blend = (old: number, now: number) =>
			elapsed > 80 ? 0 : old * 0.6 + (now / elapsed) * 0.4;
		speed = { x: blend(speed.x, dx), y: blend(speed.y, dy), at: event.timeStamp };
	}
	/** How far a flick carries on: where the glide starts as fast as the hand let go. */
	const throwOf = (velocity: number) => Math.max(-500, Math.min(500, velocity * 180));
	function release(event: PointerEvent) {
		if (!pointers.delete(event.pointerId) || pointers.size || !dragging) return;
		dragging = false;
		const fresh = !pinched && event.type === 'pointerup' && event.timeStamp - speed.at < 60;
		if (fresh && Math.hypot(speed.x, speed.y) > 0.15 && !prefersReducedMotion.current)
			glide(pan(camera, throwOf(speed.x), throwOf(speed.y)), 540);
	}
	function onclickcapture(event: MouseEvent) {
		// The end of a drag is not a click. Keyboard clicks have no detail.
		if (!moved || !event.detail) return;
		event.preventDefault();
		event.stopPropagation();
	}

	function onwheel(event: WheelEvent) {
		if (!alone && !event.ctrlKey && !event.metaKey) return;
		event.preventDefault();
		stop();
		held = false;
		const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
		let [dx, dy] = [event.deltaX * unit, event.deltaY * unit];
		if (event.ctrlKey || event.metaKey) {
			const turn = Math.max(-30, Math.min(30, dy));
			camera = zoomAt(
				camera,
				Math.exp(-turn / 100),
				size,
				fromMiddle(event.clientX, event.clientY)
			);
			return;
		}
		if (event.shiftKey && !dx) [dx, dy] = [dy, 0];
		camera = pan(camera, -dx, -dy);
	}

	/** Safari reports a trackpad pinch as gesture events. On touch screens the pointers do it. */
	const gestures: Attachment<HTMLElement> = (node) => {
		type Gesture = UIEvent & { scale: number; clientX: number; clientY: number };
		let scale = 1;
		const start = (event: Event) => {
			event.preventDefault();
			scale = 1;
		};
		const change = (event: Event) => {
			event.preventDefault();
			if (pointers.size) return;
			const gesture = event as Gesture;
			stop();
			const at = fromMiddle(gesture.clientX, gesture.clientY);
			camera = zoomAt(camera, gesture.scale / scale, size, at);
			scale = gesture.scale;
		};
		node.addEventListener('gesturestart', start);
		node.addEventListener('gesturechange', change);
		return () => {
			node.removeEventListener('gesturestart', start);
			node.removeEventListener('gesturechange', change);
		};
	};

	// --- Keyboard ----------------------------------------------------------------------------------

	// Tab visits the cards in view and then leaves the board, however far it goes on. Bringing a
	// half-visible card into view must not add more of them, so the reach holds while focus moves.
	let reach = $state.raw<Rect>();
	let held = false;
	function settle() {
		held = false;
		reach = viewOf(camera, size);
	}
	$effect(() => {
		const view = viewOf(camera, size);
		if (!measured) return;
		const timer = setTimeout(() => {
			if (!held) reach = view;
		}, 120);
		return () => clearTimeout(timer);
	});

	function onfocusin(event: FocusEvent) {
		const target = event.target as HTMLElement;
		if (target === board || !target.matches(':focus-visible')) return;
		const box = target.getBoundingClientRect();
		const frame = board!.getBoundingClientRect();
		// Clear of the controls above and the page's own below.
		const need = (start: number, end: number, from: number, to: number) =>
			end - start > to - from || start < from ? from - start : Math.min(0, to - end);
		const dx = need(box.left, box.right, frame.left + 16, frame.right - 16);
		const dy = need(box.top, box.bottom, frame.top + 72, frame.bottom - 88);
		if (!dx && !dy) return;
		held = true;
		const by = scaled();
		glide(pan(camera, dx / by, dy / by));
	}
	function onfocusout(event: FocusEvent) {
		if (held && !board?.contains(event.relatedTarget as Node | null)) settle();
	}

	const ARROWS: Record<string, [number, number]> = {
		ArrowLeft: [1, 0],
		ArrowRight: [-1, 0],
		ArrowUp: [0, 1],
		ArrowDown: [0, -1]
	};
	function onkeydown(event: KeyboardEvent) {
		// Keys inside a card are the card's.
		if (event.target !== board || event.ctrlKey || event.metaKey || event.altKey) return;
		const arrow = ARROWS[event.key];
		if (arrow) glide(pan(goal ?? camera, arrow[0] * 160, arrow[1] * 160));
		else if (event.key === '+' || event.key === '=') zoomBy(1.25);
		else if (event.key === '-') zoomBy(0.8);
		else if (event.key === '0' || event.key === 'Home') reset();
		else return;
		event.preventDefault();
		held = false;
	}

	// A smaller window can need a closer view, or at the start another one.
	$effect(() => {
		const next = size;
		if (!measured) return;
		untrack(() => {
			if (camera === start || goal === start) {
				stop();
				camera = start = home(next, core);
			} else camera = zoomAt(camera, 1, next);
		});
	});
</script>

<!-- eslint-disable page/safe-attributes -- numbers computed here from cells and the camera; leaf.style is built by nodeColor(), as in Section. -->
<div
	id={node.id}
	class={['canvas', (alone || node.frame?.width === 'full') && 'full']}
	data-board
	role="group"
	aria-label="Board"
>
	<p id="{keys}-keys" class="sr-only">
		Arrow keys move the board, plus and minus zoom, and 0 returns to the start.
	</p>
	<div class="controls" role="group" aria-label="Board view">
		<Button variant="ghost" size="icon" aria-label="Zoom out" onclick={() => zoomBy(0.8)}>
			<Icon img={Minus} size={17} />
		</Button>
		<Button variant="ghost" size="icon" aria-label="Back to the start" onclick={reset}>
			<Icon img={Locate} size={17} />
		</Button>
		<Button variant="ghost" size="icon" aria-label="Zoom in" onclick={() => zoomBy(1.25)}>
			<Icon img={Plus} size={17} />
		</Button>
	</div>
	<!-- The board takes focus so the arrow keys can move it. Cards keep their own controls. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class={['board', alone && 'alone', !measured && 'unmeasured']}
		bind:this={board}
		bind:clientWidth={width}
		bind:clientHeight={height}
		role="group"
		aria-label="Cards"
		aria-describedby="{keys}-keys"
		tabindex="0"
		{@attach gestures}
		{onpointerdown}
		{onpointermove}
		onpointerup={release}
		onpointercancel={release}
		{onclickcapture}
		{onwheel}
		{onkeydown}
		{onfocusin}
		{onfocusout}
		ondragstart={(event) => event.preventDefault()}
	>
		<div
			class="dots"
			style:background-size="{dots}px {dots}px"
			style:transform="translate({mod(-camera.x * camera.zoom, dots)}px, {mod(
				-camera.y * camera.zoom,
				dots
			)}px)"
		></div>
		<div
			class="world"
			style:--desk-ink="url(#{keys}-desk)"
			style:--paper-ink="url(#{keys}-paper)"
			style:scale={measured ? camera.zoom : 'var(--start)'}
			style:--start="clamp({START_ZOOM}, min(tan(atan2(100cqw - {PEEK * 2}px, {core.right -
				core.left +
				GAP * 2}px)), tan(atan2(100cqh - var(--above) - var(--below), {core.bottom - core.top}px))),
			1)"
		>
			<div
				class="cards"
				style:transform="translate({originX - camera.x}px, {originY - camera.y}px)"
			>
				{#each placed as { id, card: leaf, ...box } (id)}
					<div
						class={['place', inkOf(leaf)]}
						style="left: {box.x - originX}px; top: {box.y -
							originY}px; width: {box.width}px; height: {box.height}px; rotate: {box.angle}deg; {leaf.style ??
							''}"
						inert={reach && !touches(box, reach)}
					>
						<BaseCard item={itemAt(id, leaf)}>
							<Body {leaf} />
						</BaseCard>
					</div>
				{/each}
			</div>
		</div>
	</div>
	<svg class="inks" width="0" height="0" aria-hidden="true">
		{#each ['desk', 'paper'] as ink (ink)}
			<filter id="{keys}-{ink}" color-interpolation-filters="sRGB">
				<feFlood class={ink} />
				<feComposite in2="SourceGraphic" operator="in" />
			</filter>
		{/each}
	</svg>
</div>

<style>
	.canvas {
		position: relative;
		isolation: isolate;
		container: board / size;
		height: min(80svh, 44rem);
		overflow: clip;
		border-radius: var(--theme-card-radius);
		/* Opaque: a theme's own texture stays still, and would shimmer under moving dots. */
		background: var(--frame-bg, var(--theme-page-bg));
		color: var(--frame-fg, var(--theme-text));
	}
	.full {
		height: 100dvh;
		border-radius: 0;
	}
	/* Above a frame's padding rule for its sections: the board goes to its edges. */
	div.canvas[data-board] {
		padding: 0;
	}
	.board {
		position: absolute;
		inset: 0;
		overflow: clip;
		cursor: grab;
		user-select: none;
		-webkit-user-select: none;
		outline: none;
	}
	.board,
	.board :global(*) {
		touch-action: pan-y;
	}
	/* As `home` in board.ts, for the first paint. */
	.unmeasured {
		--above: 64px;
		--below: 88px;
	}
	@container board (height < 500px) {
		.unmeasured {
			--above: 12px;
			--below: 76px;
		}
	}
	.unmeasured .world {
		top: calc(50% + (var(--above) - var(--below)) / 2);
	}
	.alone,
	.alone :global(*) {
		touch-action: none;
	}
	.board:active {
		cursor: grabbing;
	}
	.board:focus-visible::after {
		content: '';
		position: absolute;
		inset: 4px;
		border: 2px solid currentColor;
		border-radius: 12px;
		pointer-events: none;
	}
	/* Larger than the view by the widest step, so moving it by a part of one leaves no edge. */
	.dots {
		position: absolute;
		inset: -80px;
		background-image: radial-gradient(
			circle,
			color-mix(in srgb, var(--design-secondary, currentColor) 45%, transparent) 1.2px,
			transparent 1.6px
		);
		background-position: 50% 50%;
	}
	.world,
	.cards {
		position: absolute;
		width: 0;
		height: 0;
	}
	.world {
		top: 50%;
		left: 50%;
		transform-origin: 0 0;
	}
	.cards {
		top: 0;
		left: 0;
	}
	.place {
		position: absolute;
		container: card / size;
	}
	/* Whether the drawing is still strokes or already a file. */
	.desk-ink :global(.card-inner > :is(svg, img)) {
		filter: var(--desk-ink);
	}
	.paper-ink :global(.card-inner > :is(svg, img)) {
		filter: var(--paper-ink);
	}
	.controls {
		position: absolute;
		z-index: 2;
		top: max(12px, env(safe-area-inset-top));
		right: max(12px, env(safe-area-inset-right));
		display: flex;
		padding: 2px;
		border: 1px solid color-mix(in srgb, currentColor 14%, transparent);
		border-radius: 99px;
		background: color-mix(in srgb, var(--frame-bg, var(--theme-page-bg)) 92%, transparent);
		backdrop-filter: blur(12px);
	}
	.inks {
		position: absolute;
	}
	.desk {
		flood-color: var(--design-secondary, currentColor);
	}
	.paper {
		flood-color: var(--theme-card-accent-text, white);
	}
	.controls :global(button) {
		border-radius: 99px;
		color: inherit;
	}
</style>
