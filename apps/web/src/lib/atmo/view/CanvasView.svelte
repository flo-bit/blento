<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Button, Icon } from '@atmo-dev/kit';
	import Locate from '@sketchyicons/svelte/icons/locate';
	import Minus from '@sketchyicons/svelte/icons/minus';
	import Plus from '@sketchyicons/svelte/icons/plus';
	import { SceneView, type HostResolver } from '@atmo-dev/canvas/renderer';
	import { zoomAt, type HostObject, type Viewport } from '@atmo-dev/canvas/data';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import { cardLabel, homeRect, homeView, idOf, readCanvas, worldRect } from '#lib/page/canvas.ts';
	import type { Grid, Leaf } from '#lib/page/types.ts';
	import Body from './Body.svelte';

	// A Canvas section as published: the stored scene, its cards drawn by the site's own card views.
	// The world is laid out once at its own size; the camera only moves and scales it, so the first
	// paint (before any script) already opens on the authored view.
	let { node, solo = false }: { node: Grid; solo?: boolean } = $props();

	const canvas = $derived(
		readCanvas(
			{ id: node.id, style: { canvas: node.canvas } },
			node.children.map((leaf) => ({ id: leaf.id, placement: placementOf(leaf) }))
		)
	);
	/** A card without a stored placement falls back to its wide grid cell. */
	function placementOf({ item }: Leaf) {
		return {
			$type: 'page.atmo.placement#gridCell',
			wide: { x: item.x, y: item.y, width: item.w, height: item.h }
		};
	}
	const leaves = $derived(new Map(node.children.map((leaf) => [leaf.id, leaf])));
	const world = $derived(worldRect(canvas));
	const start = $derived(homeRect(canvas));
	const scene = $derived(canvas.scene);
	const fixed = $derived(canvas.options.surface.kind === 'fixed');
	const PAD = 16;

	const resolveHost: HostResolver = (ref) => (leaves.has(idOf(ref)) ? card : undefined);
	const hostLabel = (placement: HostObject) => {
		const leaf = leaves.get(idOf(placement.ref));
		return leaf ? cardLabel(leaf.item) : undefined;
	};

	let box = $state<HTMLElement>();
	let width = $state(0);
	let height = $state(0);
	let camera = $state.raw<Viewport>();
	let home: Viewport | undefined;
	const opening = () => homeView(start, width, height, PAD);

	onMount(() => {
		camera = home = opening();
	});
	// A turned phone or a resized window starts afresh while the view is still at the start.
	$effect(() => {
		const next = { width, height };
		if (!next.width || !next.height) return;
		untrack(() => {
			if (!camera || camera === home) camera = home = opening();
		});
	});

	// --- Moving ------------------------------------------------------------------------------------

	let frame = 0;
	function glide(to: Viewport, duration = 260) {
		cancelAnimationFrame(frame);
		if (!camera || prefersReducedMotion.current) {
			camera = to;
			return;
		}
		const from = camera;
		let begun: number | undefined;
		const step = (now: number) => {
			begun ??= now;
			const t = Math.min(1, (now - begun) / duration);
			const k = 1 - (1 - t) ** 3;
			const mix = (a: number, b: number) => a + (b - a) * k;
			camera = { x: mix(from.x, to.x), y: mix(from.y, to.y), scale: mix(from.scale, to.scale) };
			if (t < 1) frame = requestAnimationFrame(step);
			else camera = to === home ? home : to;
		};
		frame = requestAnimationFrame(step);
	}
	const MIN = 0.1;
	const MAX = 3;
	const clamp = (scale: number) => Math.min(MAX, Math.max(MIN, scale));
	const middle = () => ({ x: width / 2, y: height / 2 });
	function zoomBy(factor: number, at = middle()) {
		if (!camera) return;
		glide(zoomAt(camera, at, clamp(camera.scale * factor)));
	}
	const reset = () => glide((home = opening()), 420);
	const local = (x: number, y: number) => {
		const rect = box!.getBoundingClientRect();
		const by = rect.width / width || 1;
		return { x: (x - rect.left) / by, y: (y - rect.top) / by };
	};

	// A short mixed page still owns vertical gestures, even before its media loads.
	onMount(() => () => cancelAnimationFrame(frame));

	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- gesture bookkeeping only
	const pointers = new Map<number, { x: number; y: number }>();
	let dragging = false;
	let moved = false;
	let pressed = { x: 0, y: 0 };
	const grip = () => {
		const [a, b = a] = [...pointers.values()];
		return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) };
	};
	function onpointerdowncapture(event: PointerEvent) {
		// A canceled drag has no click. Reset before controls such as WebTile Stop
		// handle the next press and stop it bubbling to the pan handler.
		if (event.isPrimary) {
			pointers.clear();
			dragging = moved = false;
		}
	}
	function onpointerdown(event: PointerEvent) {
		if (event.button !== 0) return;
		if (pointers.size === 2) return;
		cancelAnimationFrame(frame);
		if (!pointers.size) {
			moved = false;
			pressed = { x: event.clientX, y: event.clientY };
		}
		pointers.set(event.pointerId, local(event.clientX, event.clientY));
		if (pointers.size === 2) grab();
	}
	function grab() {
		dragging = moved = true;
		for (const id of pointers.keys()) box?.setPointerCapture(id);
	}
	function onpointermove(event: PointerEvent) {
		if (!pointers.has(event.pointerId) || !camera) return;
		if (!event.buttons) return release(event);
		const before = grip();
		if (!dragging) {
			if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 6) return;
			grab();
		}
		pointers.set(event.pointerId, local(event.clientX, event.clientY));
		const after = grip();
		let next = { ...camera, x: camera.x + after.x - before.x, y: camera.y + after.y - before.y };
		if (before.spread && after.spread)
			next = zoomAt(next, after, clamp((next.scale * after.spread) / before.spread));
		camera = next;
	}
	function release(event: PointerEvent) {
		if (!pointers.delete(event.pointerId) || pointers.size) return;
		dragging = false;
	}
	function onclickcapture(event: MouseEvent) {
		// The end of a drag is not a click. Keyboard clicks have no detail.
		if (!moved || !event.detail) return;
		moved = false;
		event.preventDefault();
		event.stopPropagation();
	}
	function onwheel(event: WheelEvent) {
		if (!camera) return;
		const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
		let [dx, dy] = [event.deltaX * unit, event.deltaY * unit];
		// Among other sections an upright wheel scrolls the page; a sideways one moves the canvas.
		const sideways = Math.abs(dx) > Math.abs(dy);
		if (!solo && !event.ctrlKey && !event.metaKey && !sideways) return;
		event.preventDefault();
		cancelAnimationFrame(frame);
		if (!solo && sideways) dy = 0;
		if (event.ctrlKey || event.metaKey) {
			const turn = Math.max(-30, Math.min(30, dy));
			camera = zoomAt(
				camera,
				local(event.clientX, event.clientY),
				clamp(camera.scale * Math.exp(-turn / 100))
			);
			return;
		}
		if (event.shiftKey && !dx) [dx, dy] = [dy, 0];
		camera = { ...camera, x: camera.x - dx, y: camera.y - dy };
	}
	/** Safari reports a trackpad pinch as gesture events. */
	const gestures: Attachment<HTMLElement> = (element) => {
		type Gesture = UIEvent & { scale: number; clientX: number; clientY: number };
		let scale = 1;
		const begin = (event: Event) => {
			event.preventDefault();
			scale = 1;
		};
		const change = (event: Event) => {
			event.preventDefault();
			if (pointers.size || !camera) return;
			const gesture = event as Gesture;
			camera = zoomAt(
				camera,
				local(gesture.clientX, gesture.clientY),
				clamp((camera.scale * gesture.scale) / scale)
			);
			scale = gesture.scale;
		};
		element.addEventListener('gesturestart', begin);
		element.addEventListener('gesturechange', change);
		return () => {
			element.removeEventListener('gesturestart', begin);
			element.removeEventListener('gesturechange', change);
		};
	};
	const ARROWS: Record<string, [number, number]> = {
		ArrowLeft: [1, 0],
		ArrowRight: [-1, 0],
		ArrowUp: [0, 1],
		ArrowDown: [0, -1]
	};
	function onkeydown(event: KeyboardEvent) {
		if (event.target !== box || event.ctrlKey || event.metaKey || event.altKey || !camera) return;
		const arrow = ARROWS[event.key];
		if (arrow) glide({ ...camera, x: camera.x + arrow[0] * 160, y: camera.y + arrow[1] * 160 });
		else if (event.key === '+' || event.key === '=') zoomBy(1.25);
		else if (event.key === '-') zoomBy(0.8);
		else if (event.key === '0' || event.key === 'Home') reset();
		else return;
		event.preventDefault();
	}
	/** A card reached with Tab comes into view. */
	function onfocusin(event: FocusEvent) {
		const target = event.target as HTMLElement;
		if (!camera || target === box || !target.matches(':focus-visible')) return;
		const rect = target.getBoundingClientRect();
		const frame = box!.getBoundingClientRect();
		const need = (a: number, b: number, from: number, to: number) =>
			b - a > to - from || a < from ? from - a : Math.min(0, to - b);
		const dx = need(rect.left, rect.right, frame.left + 16, frame.right - 16);
		const dy = need(rect.top, rect.bottom, frame.top + 64, frame.bottom - 16);
		if (dx || dy) glide({ ...camera, x: camera.x + dx, y: camera.y + dy });
	}

	// Before the canvas is measured (and in the stored HTML), CSS places the world as `homeView`
	// would: scaled to fit the opening with `PAD` around it, its middle in the middle.
	const fit = $derived.by(() => {
		const wide = `tan(atan2(100cqw - ${PAD * 2}px, ${start.width}px))`;
		const tall = `tan(atan2(100cqh - ${PAD * 2}px, ${start.height}px))`;
		return `max(min(${wide}, ${tall}), min(0.55, ${tall}))`;
	});
	const transform = $derived(
		camera
			? `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale}) translate(${world.x}px, ${world.y}px)`
			: `translate(50cqw, 50cqh) scale(${fit}) translate(${world.x - start.x - start.width / 2}px, ${world.y - start.y - start.height / 2}px)`
	);
	const keys = $props.id();
	/** Words written on the canvas, for readers that cannot see the drawing (it is hidden from them). */
	const words = $derived(
		scene.objects.flatMap((o) =>
			o.kind === 'text' && o.text.trim()
				? [o.text.trim()]
				: (o.kind === 'rectangle' || o.kind === 'ellipse') && o.text?.trim()
					? [o.text.trim()]
					: []
		)
	);
</script>

<!-- eslint-disable page/safe-attributes -- leaf.style comes from nodeColor(); geometry below uses validated scene numbers. -->
{#snippet card(placement: HostObject)}
	{@const leaf = leaves.get(idOf(placement.ref))}
	{#if leaf}
		<div class="place" style={leaf.style ?? ''}>
			<BaseCard item={leaf.item}>
				<Body {leaf} />
			</BaseCard>
		</div>
	{/if}
{/snippet}

<div
	id={node.id}
	class={['atmo-canvas', (solo || node.frame?.width === 'full') && 'full']}
	data-canvas
	data-surface={fixed ? 'fixed' : 'infinite'}
	role="group"
	aria-label="Canvas"
>
	<p id="{keys}-keys" class="sr-only">
		Arrow keys move the canvas, plus and minus zoom, and 0 returns to the start.
	</p>
	{#if words.length}
		<ul class="sr-only">
			{#each words as text, i (i)}<li>{text}</li>{/each}
		</ul>
	{/if}
	<div class="controls" role="group" aria-label="Canvas view">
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
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (the canvas takes focus so the arrow keys can move it; cards keep their own controls) -->
	<div
		class={['view', solo && 'alone']}
		bind:this={box}
		bind:clientWidth={width}
		bind:clientHeight={height}
		role="group"
		aria-label="Cards"
		aria-describedby="{keys}-keys"
		tabindex="0"
		{@attach gestures}
		{onpointerdowncapture}
		{onpointerdown}
		{onpointermove}
		onpointerup={release}
		onpointercancel={release}
		{onclickcapture}
		{onwheel}
		{onkeydown}
		{onfocusin}
		ondragstart={(event) => event.preventDefault()}
	>
		<div
			class="world"
			style:width="{world.width}px"
			style:height="{world.height}px"
			style:transform
		>
			<SceneView
				{scene}
				viewport={{ x: -world.x, y: -world.y, scale: 1 }}
				{resolveHost}
				{hostLabel}
			/>
		</div>
	</div>
</div>

<style>
	.atmo-canvas {
		position: relative;
		isolation: isolate;
		height: min(80svh, 44rem);
		overflow: clip;
		border-radius: var(--theme-card-radius);
		background: var(--frame-bg, var(--theme-page-bg));
		color: var(--frame-fg, var(--theme-text));
	}
	.full {
		height: 100dvh;
		border-radius: 0;
	}
	div.atmo-canvas[data-canvas] {
		padding: 0;
	}
	.view {
		position: absolute;
		inset: 0;
		overflow: clip;
		container-type: size;
		cursor: grab;
		outline: none;
	}
	.view,
	.view :global(*) {
		touch-action: pan-y;
	}
	.alone,
	.alone :global(*) {
		touch-action: none;
	}
	.view:active {
		cursor: grabbing;
	}
	.view:focus-visible::after {
		content: '';
		position: absolute;
		inset: 4px;
		border: 2px solid currentColor;
		border-radius: 12px;
		pointer-events: none;
	}
	.world {
		position: absolute;
		top: 0;
		left: 0;
		transform-origin: 0 0;
	}
	/* Cards draw their own shadow: the placement must not clip it. */
	.world :global(.placement > .content) {
		overflow: visible;
	}
	/* A fixed page has the site's own paper, as in the editor. */
	[data-surface='fixed'] .world :global(svg > g[data-world] > rect:first-child) {
		fill: var(--theme-card-bg, var(--theme-page-bg, #fff));
	}
	.place {
		width: 100%;
		height: 100%;
		container: card / size;
	}
	/* The site's text color for ink and words left in the default color. */
	.world :global(path[fill='#18181b']) {
		fill: currentColor;
	}
	.world :global(path[stroke='#18181b']) {
		stroke: currentColor;
	}
	.world :global(.canvas-text:is([style*='#18181b'], [style*='rgb(24, 24, 27)'])) {
		color: currentColor !important;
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
	.controls :global(button) {
		border-radius: 99px;
		color: inherit;
	}
</style>
