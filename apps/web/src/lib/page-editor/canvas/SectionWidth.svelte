<script lang="ts">
	import { flushSync, onDestroy } from 'svelte';
	import Sheet from '../ui/Sheet.svelte';
	import WidthChoice, { labels, widths, type Width } from '../ui/WidthChoice.svelte';

	let {
		name,
		width,
		narrow,
		visible,
		commit
	}: {
		name: string;
		width: Width;
		narrow: boolean;
		visible: boolean;
		commit: (width: Width) => void;
	} = $props();
	const index = $derived(widths.indexOf(width ?? (narrow ? 'narrow' : 'normal')));
	const description = $props.id();
	let anchor = $state<HTMLButtonElement>();
	let open = $state(false);
	let moved = $state(false);
	let drag = $state<{
		pointer: number;
		side: number;
		start: number;
		initial: Width;
		from: number;
		to: number;
		frame: HTMLElement;
		site: HTMLElement;
		scale: number;
		size: number;
		limits: number[];
		stops: number[];
		top: number;
	}>();

	let settling: (() => void) | undefined;
	// Use the measured result of the preset, not an estimate. The profile column
	// can also change when the last narrow section becomes wider (or vice versa).
	function snap(button: HTMLButtonElement, value: Width) {
		const section = button.closest('section')!;
		const frame = section.closest<HTMLElement>('.section-frame')!;
		const profile = frame.parentElement?.querySelector<HTMLElement>(
			':scope > [data-profile-column]'
		);
		const before = section.offsetWidth;
		const profileBefore = profile?.offsetWidth;
		settling?.();
		// Measure and start the animation before the preset can paint for a frame.
		flushSync(() => {
			cancel();
			if (value !== width) commit(value);
		});
		if (!frame.isConnected || drag || matchMedia('(prefers-reduced-motion: reduce)').matches)
			return;
		const after = section.offsetWidth;
		const profileAfter = profile?.offsetWidth;
		const step = (size: number) => ({
			width: `${size}px`,
			marginInline: `calc((100% - ${size}px) / 2)`,
			maxWidth: 'none'
		});
		const timing = { duration: 180, easing: 'ease-out', fill: 'both' } as const;
		const animations: Animation[] = [];
		if (before !== after) {
			frame.dataset.settling = '';
			animations.push(frame.animate([step(before), step(after)], timing));
		}
		if (profile && profileBefore && profileAfter && profileBefore !== profileAfter)
			animations.push(profile.animate([step(profileBefore), step(profileAfter)], timing));
		if (!animations.length) return;
		settling = () => {
			delete frame.dataset.settling;
			for (const animation of animations) animation.cancel();
			settling = undefined;
		};
		animations[0].onfinish = settling;
	}
	function start(event: PointerEvent, side: number) {
		if (event.button !== 0 || !event.isPrimary || drag) return;
		settling?.();
		const button = event.currentTarget as HTMLButtonElement;
		const section = button.closest('section')!;
		const frame = section.closest<HTMLElement>('.section-frame')!;
		const site = frame.closest<HTMLElement>('[data-atmo-site]')!;
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
		const scale = section.getBoundingClientRect().width / section.offsetWidth;
		const parent = frame.parentElement!.clientWidth;
		const canvas = site.clientWidth;
		const sideRail = frame.classList.contains('side');
		const edge = Math.max(rem, Math.min(canvas * 0.03, rem * 2.5));
		// Match the editor's frame and inset rules. On small screens several widths
		// coincide, so give each preset a minimum travel distance of its own.
		const normal = sideRail ? parent : Math.min(canvas, 56 * rem);
		const limits = [
			Math.min(31 * rem, normal - 4 * rem),
			normal - 2 * edge,
			(sideRail ? parent : Math.min(80 * rem, canvas)) - 2 * edge,
			(sideRail ? parent : canvas) - 2 * rem
		];
		const stops = [0];
		for (let i = 1; i < limits.length; i++)
			stops.push(stops[i - 1] + Math.max(24, (limits[i] - limits[i - 1]) / 2));
		moved = false;
		drag = {
			pointer: event.pointerId,
			side,
			start: event.clientX,
			initial: width,
			from: index,
			to: index,
			frame,
			site,
			scale,
			size: section.offsetWidth,
			limits,
			stops,
			top: section.offsetHeight / 2
		};
		button.setPointerCapture(event.pointerId);
	}
	function move(event: PointerEvent) {
		if (!drag || drag.pointer !== event.pointerId) return;
		const { side, start, from, size, stops, limits, scale, frame } = drag;
		const delta = (side * (event.clientX - start)) / scale;
		if (!moved && Math.abs(delta) < 3) return;
		moved = true;
		const position = stops[from] + delta;
		drag.to = stops.reduce(
			(best, stop, i) => (Math.abs(stop - position) < Math.abs(stops[best] - position) ? i : best),
			from
		);
		const live = Math.max(
			Math.min(limits[0], size),
			Math.min(Math.max(limits[3], size), size + delta * 2)
		);
		// Reserve scroll space at the bottom of the canvas, not between sections.
		if (!frame.hasAttribute('data-resizing-section')) {
			drag.site.style.minHeight = `${drag.site.offsetHeight}px`;
			frame.dataset.resizingSection = '';
		}
		frame.style.setProperty('--live-width', `${live}px`);
	}
	function cancel() {
		if (!drag) return;
		const { frame, site } = drag;
		delete frame.dataset.resizingSection;
		frame.style.removeProperty('--live-width');
		// A Grid restores its height one ResizeObserver frame after its width.
		if (site.style.minHeight)
			requestAnimationFrame(() =>
				requestAnimationFrame(() => {
					if (!site.querySelector('[data-resizing-section]'))
						site.style.removeProperty('min-height');
				})
			);
		drag = undefined;
	}
	onDestroy(() => {
		cancel();
		settling?.();
	});
	function end(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointer) return;
		const { initial, from, to } = drag;
		if (moved && initial === width)
			snap(event.currentTarget as HTMLButtonElement, from === to ? initial : widths[to]);
		else cancel();
	}
	function key(event: KeyboardEvent, side: number) {
		if (drag) return;
		const steps: Record<string, number> = {
			ArrowRight: side,
			ArrowLeft: -side,
			ArrowUp: 1,
			ArrowDown: -1,
			Home: -index,
			End: 3 - index
		};
		if (!Object.hasOwn(steps, event.key)) return;
		event.preventDefault();
		event.stopPropagation();
		const next = index + steps[event.key];
		if (widths[next] && index !== next)
			snap(event.currentTarget as HTMLButtonElement, widths[next]);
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
		window.addEventListener('blur', cancel);
		return () => {
			window.removeEventListener('keydown', escape, true);
			window.removeEventListener('blur', cancel);
		};
	});
</script>

<span id={description} class="sr-only" aria-live="polite">
	{width ? labels[width] : 'Automatic'}. Use the arrow keys or choose a width.
</span>
{#each [-1, 1] as side (side)}
	<button
		type="button"
		aria-label="Resize {name} section from {side === 1 ? 'right' : 'left'}"
		aria-describedby={description}
		title="{width ? labels[width] : 'Automatic'} · Drag or use ← and →"
		class={[
			'grip absolute z-10 grid touch-none place-items-center rounded-full',
			side === 1 ? 'right-0' : 'left-0',
			!visible &&
				!open &&
				!drag &&
				'opacity-0 group-focus-within/section:opacity-100 group-hover/section:opacity-100'
		]}
		style:top={drag ? `${drag.top}px` : '50%'}
		style:translate="{side * 50}% -50%"
		onpointerdown={(e) => start(e, side)}
		onpointermove={move}
		onpointerup={end}
		onpointercancel={cancel}
		onlostpointercapture={cancel}
		onkeydown={(e) => key(e, side)}
		onclick={(e) => {
			e.stopPropagation();
			if (moved && e.detail !== 0) return;
			anchor = e.currentTarget;
			open = true;
		}}
	>
		<span
			style:translate="{side * 10}px"
			aria-hidden="true"
			class="bg-base-50 dark:bg-base-900 border-base-400 dark:border-base-500 pointer-events-none h-7 w-2 rounded-full border shadow-sm"
		></span>
		{#if drag?.side === side && moved}
			<span
				class={[
					'bg-base-900 text-base-50 dark:bg-base-50 dark:text-base-900 pointer-events-none absolute rounded-md px-2 py-1 text-xs whitespace-nowrap shadow',
					side === 1 ? 'right-full' : 'left-full'
				]}
			>
				{labels[widths[drag.to]]}
			</span>
		{/if}
	</button>
{/each}
{#if anchor}
	<Sheet
		bind:open
		{anchor}
		title="{name} width"
		onCloseAutoFocus={(event) => {
			event.preventDefault();
			anchor?.focus({ preventScroll: true });
		}}
	>
		<WidthChoice
			{width}
			commit={(value) => {
				if (anchor && width !== value) snap(anchor, value);
				open = false;
			}}
		/>
	</Sheet>
{/if}

<style>
	.grip {
		width: 28px;
		height: 44px;
		cursor: ew-resize;
	}
	.grip:is(:focus-visible, :hover, :active) > span:first-child {
		background: var(--color-accent-500);
	}
	:global(.section-frame.editing[data-resizing-section]) {
		overflow-anchor: none;
		width: var(--live-width) !important;
		max-width: none !important;
		margin-inline: calc((100% - var(--live-width)) / 2) !important;
	}
	:global(
		.section-frame.editing:is([data-resizing-section], [data-settling])
			[data-transfer-grid]
			> [data-node]
	) {
		transition: none;
	}
	:global(
		.section-frame.editing:is([data-resizing-section], [data-settling]) > section[data-section]
	) {
		margin-inline: 0 !important;
		width: 100% !important;
		max-width: none !important;
	}
</style>
