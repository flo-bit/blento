<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { MoveVertical } from '@sketchyicons/svelte';
	import { MAX_GAP, MIN_GAP, snapGap } from '#lib/page/section-look.ts';
	import { onDestroy } from 'svelte';
	let {
		name,
		gap,
		visible,
		touch,
		commit,
		open
	}: {
		name: string;
		gap?: number;
		visible: boolean;
		touch: boolean;
		commit: (value: number | undefined) => void;
		open: (button: HTMLButtonElement) => void;
	} = $props();
	let drag = $state<{
		pointer: number;
		start: number;
		initial: number;
		value: number;
		scale: number;
		frame: HTMLElement;
	}>();
	let moved = false;
	function start(event: PointerEvent) {
		if (event.button !== 0 || !event.isPrimary || drag) return;
		const button = event.currentTarget as HTMLButtonElement;
		const frame = button.closest<HTMLElement>('.section-frame');
		if (!frame) return;
		moved = false;
		drag = {
			pointer: event.pointerId,
			start: event.clientY,
			initial: gap ?? 0,
			value: gap ?? 0,
			scale: frame.getBoundingClientRect().width / frame.offsetWidth,
			frame
		};
		button.setPointerCapture(event.pointerId);
	}
	function move(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointer) return;
		const delta = (event.clientY - drag.start) / drag.scale;
		if (!moved && Math.abs(delta) < 4) return;
		moved = true;
		drag.value = snapGap(drag.initial + delta, drag.initial < 0);
		drag.frame.style.setProperty('--live-gap', `${drag.value}px`);
	}
	function cancel() {
		if (!drag) return;
		// Keep capture through pointerup on Escape: otherwise release lands on the paper
		// that slid back under the pointer and can inadvertently open its palette.
		drag.frame.style.removeProperty('--live-gap');
		drag = undefined;
	}
	onDestroy(cancel);
	function end(event: PointerEvent) {
		if (!drag || drag.pointer !== event.pointerId) return;
		const { initial, value } = drag;
		cancel();
		if (initial !== value && initial === (gap ?? 0)) commit(value);
	}
	function key(event: KeyboardEvent) {
		if (drag || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
		event.preventDefault();
		event.stopPropagation();
		const overlap = (gap ?? 0) < 0;
		const step = overlap ? 4 : event.shiftKey ? 32 : 8;
		const next =
			event.key === 'Home'
				? overlap
					? MIN_GAP
					: 0
				: event.key === 'End'
					? MAX_GAP
					: snapGap((gap ?? 0) + (event.key === 'ArrowDown' ? step : -step), overlap);
		if (next !== gap) commit(next);
	}
	$effect(() => {
		if (!drag) return;
		function escape(event: KeyboardEvent) {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			event.stopPropagation();
			moved = true;
			cancel();
		}
		window.addEventListener('keydown', escape, true);
		return () => window.removeEventListener('keydown', escape, true);
	});
</script>

<button
	type="button"
	class={[
		'gap-control bg-base-50 dark:bg-base-900 border-base-300 dark:border-base-700 text-base-700 dark:text-base-200 hover:bg-base-100 dark:hover:bg-base-800 absolute right-8 z-10 inline-flex touch-none items-center justify-center gap-1 rounded-full border px-2 text-xs tabular-nums shadow-sm',
		!visible &&
			!touch &&
			!drag &&
			'opacity-0 group-focus-within/section:opacity-100 group-hover/section:opacity-100'
	]}
	aria-label="Gap above {name}"
	title="Drag or use ↑ and ↓. Click to choose a gap or overlap."
	onpointerdown={start}
	onpointermove={move}
	onpointerup={end}
	onpointercancel={cancel}
	onlostpointercapture={cancel}
	onkeydown={key}
	onclick={(e) => {
		e.stopPropagation();
		if (!moved || e.detail === 0) open(e.currentTarget);
	}}
>
	<Icon img={MoveVertical} size={15} />
	<span aria-live="polite">
		{drag ? `${drag.value}px` : gap === undefined ? 'Gap' : `${gap}px`}
	</span>
</button>

<style>
	.gap-control {
		top: -31px;
		height: 1.75rem;
		cursor: ns-resize;
		font-size: 0.75rem;
	}
	@media (pointer: coarse) {
		.gap-control {
			top: -2.45rem;
			height: 2.125rem;
		}
	}
</style>
