<script lang="ts">
	import { onDestroy, tick, untrack, type Snippet } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { family, type Design, type Swatch, type ColorRole } from './catalog.ts';
	import PaintSample from './PaintSample.svelte';
	import type { Turn } from './paint-turn.ts';
	let {
		items,
		initial,
		onselect,
		oncustom,
		onedit,
		raised,
		onactivate,
		card,
		onapply,
		turn
	}: {
		items: {
			name: string;
			colors: Swatch;
			design?: Design;
			current?: boolean;
			custom?: boolean;
			serial?: number;
			role?: ColorRole;
			baseSeed?: string;
		}[];
		initial: number;
		onselect?: (index: number) => void;
		oncustom?: () => void;
		onedit?: (role: ColorRole) => void;
		/** A sample held above the others. */
		raised?: number;
		/** Report only the sample that is clicked or settled on, the centered one included, and
		 * leave vertical scrolling to the page. Without it every sample passing by is selected.
		 * Paint samples then stand on the same wheel as designs. */
		onactivate?: (index: number) => void;
		/** What a design sample shows instead of its own print. */
		card?: Snippet<[number]>;
		/** Paint samples only, with `onactivate`: the button on the raised one. */
		onapply?: () => void;
		/** Paint samples only, with `onactivate`: the whole wheel between palettes and single colors. */
		turn?: Turn & { tint: (offset: number) => string };
	} = $props();
	// Each collection is keyed by its owner. Colors can change without moving the pivot.
	const count = untrack(() => items.length);
	const wrap = (i: number) => ((i % count) + count) % count;
	const offset = (i: number) => wrap(i + count / 2) - count / 2;
	let position = $state(untrack(() => initial));
	const selected = $derived(wrap(Math.round(position)));
	let root: HTMLDivElement;
	let width = $state(0);
	// Unmeasured (the server's copy) is not small: CSS sizes it by the screen until it measures.
	const small = $derived(width > 0 && width < 560);
	const paint = $derived(!items[0].design && !onactivate);
	const pitch = $derived(paint ? (small ? 82 : 108) : small ? 99 : 146);
	let frame = 0;
	let settle: ReturnType<typeof setTimeout>;
	let drag:
		| {
				id: number;
				x: number;
				start: number;
				last: number;
				time: number;
				speed: number;
				moved: boolean;
		  }
		| undefined;
	let suppress = false;
	// Where the last choice is heading, so a second arrow key counts from there.
	let goal: number | undefined;
	function stop() {
		goal = undefined;
		// Nothing to cancel on the server, where a wheel can be drawn open.
		if (frame) cancelAnimationFrame(frame);
		clearTimeout(settle);
	}
	onDestroy(stop);
	function move(next: number) {
		const old = selected;
		position = next;
		if (old === selected) return;
		onselect?.(selected);
		// Home and End may reveal a previously hidden sample. Focus after layout updates.
		if (root.contains(document.activeElement)) {
			// Enter on a sample the wheel turned to applies it, when there is a button for that.
			const part = onapply ? 'apply' : document.activeElement?.getAttribute('data-role');
			const target = part ? `[tabindex="0"][data-role="${part}"]` : '[tabindex="0"]';
			void tick().then(() =>
				root?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true })
			);
		}
	}
	function snap(target = Math.round(position), choose = true) {
		stop();
		if (choose && onactivate) {
			goal = target;
			onactivate(wrap(target));
		}
		const start = position;
		const distance = target - start;
		if (prefersReducedMotion.current || Math.abs(distance) < 0.001) {
			move(target);
			return;
		}
		const duration = 175 + Math.min(3, Math.abs(distance)) * 48;
		const time = performance.now();
		function animate(now: number) {
			const t = Math.max(0, Math.min((now - time) / duration, 1));
			move(start + distance * (1 - (1 - t) ** 3));
			if (t < 1) frame = requestAnimationFrame(animate);
		}
		frame = requestAnimationFrame(animate);
	}
	function key(event: KeyboardEvent) {
		const index = goal ?? Math.round(position);
		const target = (
			{
				ArrowLeft: index - 1,
				ArrowRight: index + 1,
				Home: index + offset(-wrap(index)),
				End: index + offset(count - 1 - wrap(index))
			} as Record<string, number>
		)[event.key];
		if (typeof target !== 'number') return;
		event.preventDefault();
		snap(target);
	}
	function down(event: PointerEvent) {
		if (event.button !== 0 || !event.isPrimary) return;
		stop();
		suppress = false;
		const button = event.currentTarget as HTMLButtonElement;
		button.setPointerCapture(event.pointerId);
		drag = {
			id: event.pointerId,
			x: event.clientX,
			start: position,
			last: event.clientX,
			time: event.timeStamp,
			speed: 0,
			moved: false
		};
	}
	function follow(event: PointerEvent) {
		if (!drag || drag.id !== event.pointerId) return;
		const dx = (drag.x - event.clientX) / (root.getBoundingClientRect().width / width);
		if (!drag.moved && Math.abs(dx) < 4) return;
		drag.moved = true;
		const elapsed = Math.max(1, event.timeStamp - drag.time);
		drag.speed = 0.4 * drag.speed + (0.6 * (drag.last - event.clientX)) / elapsed;
		drag.time = event.timeStamp;
		drag.last = event.clientX;
		move(drag.start + dx / pitch);
	}
	function release(event: PointerEvent) {
		if (!drag || drag.id !== event.pointerId) return;
		suppress = drag.moved;
		const speed = event.type === 'pointerup' && event.timeStamp - drag.time < 90 ? drag.speed : 0;
		const limit = 2.5;
		const travel = prefersReducedMotion.current
			? 0
			: Math.min(limit, Math.max(-limit, (speed * 125) / pitch));
		if (drag.moved || event.type === 'pointercancel')
			snap(Math.round(position + travel), drag.moved);
		drag = undefined;
	}
	function wheel(event: WheelEvent) {
		if (event.ctrlKey || drag) return;
		if (onactivate && Math.abs(event.deltaY) >= Math.abs(event.deltaX)) return;
		event.preventDefault();
		stop();
		const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
		const pixels = event.deltaMode === 0 ? delta : delta * 28;
		move(position + Math.max(-1, Math.min(1, pixels / Math.max(90, pitch))));
		settle = setTimeout(() => snap(), 105);
	}
	const controls = {
		onkeydown: key,
		onpointerdown: down,
		onpointermove: follow,
		onpointerup: release,
		onpointercancel: release,
		onwheel: wheel
	};
	function activate(event: MouseEvent, i: number, role?: ColorRole) {
		if (!suppress || event.detail === 0) {
			// Enter right after an arrow key means the sample the wheel is turning to.
			const ahead = goal !== undefined && Math.abs(goal - position) > 0.02;
			if (ahead && event.detail === 0 && i === selected) snap(goal);
			else if (i !== selected || Math.abs(position - Math.round(position)) > 0.02)
				snap(Math.round(position) + offset(i - selected));
			else if (role && (!onactivate || i === raised)) onedit?.(role);
			else if (items[i].custom) oncustom?.();
			else if (onactivate) snap();
		}
		suppress = false;
	}
	function apply(event: MouseEvent) {
		// The sample the wheel is turning to, when it has not arrived yet.
		if (!suppress || event.detail === 0) {
			snap(goal);
			onapply?.();
		}
		suppress = false;
	}
	function place(distance: number) {
		const a = Math.abs(distance);
		const lift = Math.max(0, 1 - a);
		if (paint) return `rotate(${distance * (small ? 19 : 22)}deg) translateY(${-lift * 16}px)`;
		return `rotate(${distance * (small ? 10 : 8)}deg) translateY(${-lift * 16}px)`;
	}
</script>

<div
	data-picker={paint ? 'fan' : 'wheel'}
	bind:this={root}
	bind:clientWidth={width}
	data-measured={width > 0 ? '' : undefined}
	class="samples"
	class:small
	class:paint
	class:lifts={!!onactivate}
>
	{#each items as { name, design: d, colors, current, custom, role, serial, baseSeed }, i (name)}
		{@const distance = offset(i - position)}
		{@const edge = small ? 2 : 3}
		{@const opacity = Math.min(1, edge + 1 - Math.abs(distance))}
		{#if !d}
			<PaintSample
				{name}
				{colors}
				{role}
				{serial}
				{baseSeed}
				{custom}
				{small}
				side={Math.sign(distance)}
				{controls}
				{opacity}
				active={i === selected}
				transform={place(distance)}
				z={onactivate && i === raised ? 1001 : 1000 - Math.round(Math.abs(distance) * 100)}
				pick={(event, id) => activate(event, i, id)}
				wheel={!!onactivate}
				raised={i === raised}
				apply={onapply && apply}
				{turn}
				tint={turn?.tint(offset(i - selected))}
			/>
		{:else}
			<button
				type="button"
				class="design-sample"
				data-index={i}
				data-raised={i === raised ? '' : undefined}
				data-texture={d.texture}
				data-corners={d.cardRadius}
				data-shadow={d.shadow}
				data-border={d.border}
				data-outline={d.outline}
				aria-label={name + (current ? ', current' : '')}
				aria-pressed={i === selected}
				aria-hidden={opacity <= 0}
				tabindex={i === selected ? 0 : -1}
				style:visibility={opacity <= 0 ? 'hidden' : 'visible'}
				style:opacity={Math.max(0, opacity)}
				style:z-index={i === raised ? 1001 : 1000 - Math.round(Math.abs(distance) * 100)}
				style:--away={Math.min(3, Math.round(Math.abs(distance)))}
				style:transform={place(distance)}
				style:--paper={'#' + colors[0]}
				style:--ink={'#' + colors[2]}
				style:--pop={'#' + colors[3]}
				style:--spot={'#' + (colors[4] ?? colors[3])}
				style:--heading={family(d.heading)}
				style:--body={family(d.body)}
				style:--weight={d.weight}
				style:--tracking={d.headingTracking === 'open'
					? '0.045em'
					: d.headingTracking === 'tight'
						? '-0.045em'
						: '0em'}
				style:--case={d.casing ?? 'none'}
				style:--slant={d.italic ? 'italic' : 'normal'}
				style:--wide={d.casing === 'uppercase' && d.heading !== 'geist-mono' ? 0.7 : 0.57}
				{...controls}
				onclick={(event) => activate(event, i)}
			>
				{#if card}{@render card(i)}{:else}
					<span class="name">{name}</span>
					<span class="print">Aa<span>.</span></span>
					<span class="bands"></span>
					<span class="number">{String(i + 1).padStart(2, '0')}{current ? ' ✓' : ''}</span>
				{/if}
			</button>
		{/if}
	{/each}
</div>

<style>
	.samples {
		position: relative;
		width: min(100vw, 820px);
		height: 168px;
		pointer-events: none;
		user-select: none;
		-webkit-user-select: none;
		isolation: isolate;
	}
	button {
		position: absolute;
		left: 50%;
		bottom: 0;
		translate: -50% 0;
		width: 98px;
		height: 135px;
		color: var(--ink);
		background-color: var(--paper);
		--faint: color-mix(in srgb, var(--ink) 14%, transparent);
		pointer-events: auto;
		touch-action: pan-y pinch-zoom;
		cursor: grab !important;
		border-radius: 6px;
		box-shadow:
			0 1px 3px #0004,
			0 6px 16px #0003,
			inset 0 0 0 1px #0002,
			inset 0 1px 1px #ffffff89;
		overflow: hidden;
		-webkit-tap-highlight-color: transparent;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 11px 0;
		gap: 4px;
	}
	button:active {
		cursor: grabbing !important;
	}
	button:focus-visible {
		outline: 2px solid #2563eb;
		outline-offset: 3px;
	}
	button::after {
		content: '';
		position: absolute;
		inset: 0;
		background:
			linear-gradient(110deg, #fff1, transparent 55%, #0001),
			repeating-linear-gradient(15deg, #00000008 0 1px, transparent 1px 3px);
		pointer-events: none;
	}
	.name {
		font: 550 12px/1.2 var(--body);
		letter-spacing: -0.02em;
	}
	.print {
		font: var(--slant) var(--weight) 42px/1.1 var(--heading);
		text-transform: var(--case);
		letter-spacing: var(--tracking);
	}
	.print span {
		color: var(--pop);
	}
	.bands {
		width: 100%;
		height: 22%;
		flex-shrink: 0;
		background: linear-gradient(to right, var(--pop) 70%, var(--spot) 70%);
	}
	.number {
		font: 500 10px/1.3 var(--body);
		letter-spacing: 0.08em;
	}
	[data-picker='wheel'] {
		height: 137px;
		width: min(100vw, 1100px);
	}
	[data-picker='wheel'] button {
		width: 136px;
		height: 220px;
		bottom: -103px;
		transform-origin: 50% 1040px;
		border-radius: 10px;
	}
	[data-picker='wheel'] button {
		padding-top: 14px;
		gap: 6px;
	}
	[data-picker='wheel'].lifts button {
		transition: translate 260ms cubic-bezier(0.3, 1.35, 0.5, 1);
	}
	[data-picker='wheel'] [data-raised] {
		translate: -50% calc(-1 * var(--raise, 56px));
	}
	[data-picker='wheel'] button[data-raised] {
		box-shadow:
			0 2px 5px #0003,
			0 18px 40px #0006,
			inset 0 0 0 1px #0002,
			inset 0 1px 1px #ffffff89;
	}
	@media (prefers-reduced-motion: reduce) {
		[data-picker='wheel'].lifts button {
			transition: none;
		}
	}
	[data-picker='wheel'] .name {
		font-size: 17px;
	}
	[data-picker='wheel'] .print {
		font-size: 59px;
	}
	[data-picker='wheel'] .bands {
		height: 30%;
	}
	/* With a dock below them, cards go on behind it and off the screen. Only their tails grow: the
	 * top, the turning point and the print stay where they are. */
	[data-picker='wheel'].lifts button {
		height: calc(220px + var(--tail));
		bottom: calc(-103px - var(--tail));
	}
	.lifts {
		--tail: 160px;
	}
	[data-picker='wheel'].lifts .bands {
		height: 58.5px;
	}
	[data-picker='wheel'].small {
		height: 115px;
	}
	/* The server cannot measure: the wheel is as wide as the screen allows, so the screen decides
	 * its room, the same as once measured. Its cards stay hidden until then (SwitcherFan). */
	@media (width < 560px) {
		[data-picker='wheel']:not([data-measured]) {
			height: 115px;
		}
	}
	[data-picker='wheel'].small button {
		width: 93px;
		height: 180px;
		bottom: -85px;
		transform-origin: 50% 570px;
	}
	[data-picker='wheel'].small button {
		padding-top: 12px;
		gap: 5px;
	}
	[data-picker='wheel'].lifts.small button {
		height: calc(180px + var(--tail));
		bottom: calc(-85px - var(--tail));
	}
	[data-picker='wheel'].lifts.small .bands {
		height: 47px;
	}
	[data-picker='wheel'].small .name {
		font-size: 13px;
	}
	[data-picker='wheel'].small .print {
		font-size: 41px;
	}
	.samples.paint {
		height: 229px;
	}
	.samples.paint.small {
		height: 205px;
	}
</style>
