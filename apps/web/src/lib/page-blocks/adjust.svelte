<script lang="ts">
	// Geometry is sampled once, before the preview can move the boundary.
	let {
		label,
		value,
		min,
		max,
		unit,
		stops,
		snapDistance = 4,
		vertical = false,
		reversed = false,
		measure,
		preview,
		commit
	}: {
		label: string;
		value: number;
		min: number;
		max: number;
		unit: string;
		stops: number[];
		snapDistance?: number;
		vertical?: boolean;
		reversed?: boolean;
		measure: (handle: HTMLElement) => (delta: number) => number;
		preview: (next?: number) => void;
		commit: (next: number) => void;
	} = $props();
	let drag = $state.raw<{
		id: number;
		origin: number;
		initial: number;
		read: (delta: number) => number;
		handle: HTMLElement;
	}>();
	const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
	const point = (e: PointerEvent) => (vertical ? e.clientY : e.clientX);
	function start(e: PointerEvent & { currentTarget: HTMLElement }) {
		if (drag || !e.isPrimary || e.button !== 0) return;
		e.stopPropagation();
		e.preventDefault();
		const handle = e.currentTarget;
		handle.focus({ preventScroll: true });
		handle.setPointerCapture(e.pointerId);
		drag = { id: e.pointerId, origin: point(e), initial: value, read: measure(handle), handle };
	}
	function move(e: PointerEvent) {
		if (!drag || drag.id !== e.pointerId) return;
		const delta = point(e) - drag.origin;
		const raw = drag.read(delta);
		const tolerance = Math.abs(drag.read(delta + snapDistance) - raw);
		const snap = stops.find((n) => Math.abs(n - raw) <= tolerance);
		preview(Math.abs(delta) < 2 ? undefined : clamp(snap ?? raw));
	}
	function cancel() {
		if (!drag) return;
		const { handle, id } = drag;
		drag = undefined;
		if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
		preview();
	}
	function finish(e: PointerEvent) {
		if (!drag || drag.id !== e.pointerId) return;
		const { initial } = drag;
		const next = value;
		cancel();
		if (next !== initial) commit(next);
	}
	function keys(e: KeyboardEvent) {
		let next = value;
		const step = e.shiftKey ? 5 : 1;
		switch (e.key) {
			case 'Escape':
				if (!drag) return;
				cancel();
				break;
			case 'Home':
				next = min;
				break;
			case 'End':
				next = max;
				break;
			case 'ArrowLeft':
				next = value + (reversed ? step : -step);
				break;
			case 'ArrowRight':
				next = value + (reversed ? -step : step);
				break;
			case 'ArrowUp':
				next = value + (vertical ? -step : step);
				break;
			case 'ArrowDown':
				next = value + (vertical ? step : -step);
				break;
			default:
				return;
		}
		e.stopPropagation();
		e.preventDefault();
		if (!drag && e.key !== 'Escape' && clamp(next) !== value) commit(clamp(next));
	}
</script>

<svelte:window onblur={cancel} />
<div
	class="adjust"
	class:vertical
	class:dragging={!!drag}
	class:snap={stops.includes(value)}
	role="slider"
	tabindex="0"
	aria-label={label}
	aria-valuemin={min}
	aria-valuemax={max}
	aria-valuenow={value}
	aria-valuetext="{value}{unit}"
	aria-orientation={vertical ? 'vertical' : 'horizontal'}
	onkeydown={keys}
	onpointerdown={start}
	onpointermove={move}
	onpointerup={finish}
	onpointercancel={cancel}
	onlostpointercapture={cancel}
	onblur={cancel}
	onclick={(e) => e.stopPropagation()}
>
	<span>{label} · {value}{unit}</span>
</div>

<style>
	.adjust {
		position: absolute;
		inset: 0 auto auto 0;
		transform: translate(-50%, -50%);
		display: grid;
		place-items: center;
		width: 30px;
		height: 44px;
		cursor: ew-resize;
		touch-action: none;
		user-select: none;
		color: #18181b;
		opacity: 0;
	}
	.adjust.vertical {
		width: 44px;
		height: 26px;
		cursor: ns-resize;
	}
	.adjust::before {
		content: '';
		background: white;
		width: 8px;
		height: 30px;
		border-radius: 99px;
		box-shadow:
			0 0 0 1px #18181b55,
			0 1px 5px #18181b40;
	}
	.adjust.vertical::before {
		width: 28px;
		height: 8px;
	}
	:global(.gap-boundary) .adjust::after {
		content: '';
		position: absolute;
		width: 18px;
		height: 2px;
		background: #71717a;
		border-radius: 4px;
	}
	:global(.split[data-side='left']) .adjust span,
	:global(.column-boundary) .adjust span,
	:global(.corner.edge) .adjust span {
		right: 100%;
		bottom: auto;
	}
	:global(.split[data-side='right']) .adjust span {
		left: 100%;
		bottom: auto;
	}
	.adjust:is(:hover, :focus-visible, .dragging)::before {
		background: var(--accent-600);
		box-shadow:
			0 0 0 2px white,
			0 1px 6px #18181b55;
	}
	:global(.split:hover) .adjust,
	:global(.track:hover) .adjust,
	:global(.media:hover) .adjust,
	.adjust:is(:hover, :focus-visible, .dragging) {
		opacity: 1;
	}
	.adjust span {
		display: none;
		pointer-events: none;
		position: absolute;
		bottom: calc(100% + 4px);
		white-space: nowrap;
		font: 500 12px/1.5 system-ui;
		letter-spacing: normal;
		color: white;
		background: #18181b;
		border-radius: 8px;
		padding: 4px 8px;
	}
	.adjust:is(:hover, :focus-visible, .dragging) span {
		display: block;
	}
	.dragging.snap span {
		background: var(--accent-700);
	}
	@media (hover: none) {
		.adjust {
			opacity: 1;
		}
	}
</style>
