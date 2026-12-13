<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { GripVertical } from '@sketchyicons/svelte';

	// Collections wrap in both axes and can have different-sized entries.
	let { label, move }: { label: string; move: (target: string) => void } = $props();
	let button: HTMLButtonElement;
	let cancel: (() => void) | undefined;
	onDestroy(() => cancel?.());
	function sites() {
		const entry = button.closest<HTMLElement>('[data-site]')!;
		const entries = [...entry.parentElement!.querySelectorAll<HTMLElement>(':scope > [data-site]')];
		return { entry, entries };
	}
	async function commit(entries: HTMLElement[], target?: HTMLElement) {
		const before = entries.map((el) => el.getBoundingClientRect());
		cancel?.();
		if (!target?.dataset.site) return;
		move(target.dataset.site);
		await tick();
		button.focus({ preventScroll: true });
		button.scrollIntoView({ block: 'nearest', behavior: 'instant' });
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		entries.forEach((el, i) => {
			const after = el.getBoundingClientRect();
			const x = before[i].left - after.left,
				y = before[i].top - after.top;
			if (x || y)
				el.animate([{ translate: `${x}px ${y}px` }, { translate: '0px 0px' }], {
					duration: 180,
					easing: 'ease-out'
				});
		});
	}
	function key(event: KeyboardEvent) {
		const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!by || cancel) return;
		event.preventDefault();
		event.stopPropagation();
		const { entry, entries } = sites();
		void commit(entries, entries[entries.indexOf(entry) + by]);
	}
	function drag(e: PointerEvent) {
		if (cancel || e.button !== 0 || !e.isPrimary) return;
		e.preventDefault();
		button.focus({ preventScroll: true });
		button.setPointerCapture(e.pointerId);
		const { entry, entries } = sites();
		let target: HTMLElement | undefined;
		const controller = new AbortController();
		const options = { signal: controller.signal };
		entry.dataset.moving = '';
		cancel = () => {
			controller.abort();
			if (button.hasPointerCapture(e.pointerId)) button.releasePointerCapture(e.pointerId);
			delete entry.dataset.moving;
			entry.style.removeProperty('translate');
			if (target) delete target.dataset.drop;
			cancel = undefined;
		};
		button.addEventListener(
			'pointermove',
			(ev) => {
				if (ev.pointerId !== e.pointerId) return;
				entry.style.translate = `${ev.clientX - e.clientX}px ${ev.clientY - e.clientY}px`;
				if (target) delete target.dataset.drop;
				target = entries.find((el) => {
					if (el === entry) return false;
					const r = el.getBoundingClientRect();
					return (
						ev.clientX >= r.left &&
						ev.clientX <= r.right &&
						ev.clientY >= r.top &&
						ev.clientY <= r.bottom
					);
				});
				if (target) target.dataset.drop = '';
			},
			options
		);
		button.addEventListener(
			'pointerup',
			(ev) => {
				if (ev.pointerId !== e.pointerId) return;
				void commit(entries, target);
			},
			options
		);
		button.addEventListener('lostpointercapture', cancel, options);
		window.addEventListener('blur', cancel, options);
		window.addEventListener(
			'keydown',
			(ev) => {
				if (ev.key !== 'Escape') return;
				ev.preventDefault();
				ev.stopPropagation();
				cancel?.();
			},
			{ ...options, capture: true }
		);
	}
</script>

<button
	bind:this={button}
	type="button"
	class="grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-full opacity-70 hover:bg-current/10 active:cursor-grabbing"
	aria-label="Move {label}"
	aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
	title="Drag or use the arrow keys"
	onkeydown={key}
	onpointerdown={drag}
>
	<Icon img={GripVertical} size={16} />
</button>

<style>
	:global([data-site][data-moving]) {
		position: relative;
		z-index: 2;
		opacity: 0.85;
	}
	:global([data-site][data-drop]) {
		box-shadow: 0 0 0 2px currentColor;
	}
</style>
