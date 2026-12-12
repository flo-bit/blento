<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { autoUpdate, computePosition, flip, hide, offset, shift } from '@floating-ui/dom';
	import { Button, Icon, IconButton } from '@atmo-dev/kit';
	import { Crop, Undo2 } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import {
		centered,
		frameStyle,
		isCentered,
		maxZoom,
		panFrame,
		readFrame,
		type ImageFrame
	} from '#lib/page/image-frame.ts';
	import type { EditorState } from '../editor.svelte.ts';

	const positions = {
		card: 'bottom-3 left-[3.25rem]',
		background: 'top-3 right-3',
		preview: 'top-1 right-1',
		portrait: '-bottom-2 -right-2 z-10',
		avatar: 'bottom-0 left-0',
		logo: 'bottom-[3px] right-[5px] z-10',
		feature: 'top-3 right-3 z-10',
		tile: 'top-[5px] left-1/2 -translate-x-1/2 z-10',
		slide: 'bottom-2 left-2 z-10'
	};
	let {
		ed,
		node,
		placement = 'card',
		layer
	}: {
		ed: EditorState;
		node: PageNode;
		placement?: keyof typeof positions;
		// Studio owns its selection and puts the trigger in its layer toolbar.
		layer?: { angle: number; image: () => HTMLImageElement | null; finish: () => void };
	} = $props();
	let selected = $derived(ed.selected === node.id);
	let active = $state(false);
	let trigger = $state<HTMLButtonElement>();
	let viewport = $state<HTMLButtonElement>();
	let tools = $state<HTMLDivElement>();
	let saved = $derived(readFrame(node.style));
	let draft = $state<ImageFrame>();
	let frame = $derived(draft ?? saved);
	let image = $state<HTMLImageElement>();
	let dragging = $state(false);

	function finish() {
		if (layer) return layer.finish();
		active = false;
		void tick().then(() => trigger?.focus({ preventScroll: true }));
	}

	$effect(() => {
		if (!selected || ed.settingsOpen) active = false;
	});

	// Keep the toolbar next to the photo, outside the clipped card, including
	// when the card is narrower than the controls or near a viewport edge.
	$effect(() => {
		const target = viewport,
			bar = tools;
		if (!target || !bar) return;
		// Scope to the actual frame, not the whole card (which can also contain
		// an icon). Story controls are siblings of the photo, above the copy.
		image = untrack(() =>
			layer
				? (layer.image() ?? undefined)
				: (target.parentElement?.querySelector<HTMLImageElement>('img.object-cover') ?? undefined)
		);
		target.focus({ preventScroll: true });
		bar.showPopover();
		const stop = autoUpdate(target, bar, () => {
			void computePosition(target, bar, {
				strategy: 'fixed',
				placement: 'bottom',
				middleware: [
					offset(10),
					flip(),
					shift({ crossAxis: true, padding: { top: 64, left: 8, right: 8, bottom: 8 } }),
					hide()
				]
			}).then(({ x, y, middlewareData }) => {
				bar.style.visibility = middlewareData.hide?.referenceHidden ? 'hidden' : 'visible';
				bar.style.left = `${x}px`;
				bar.style.top = `${y}px`;
			});
		});
		return () => {
			stop();
			image = undefined;
			draft = undefined;
			dragging = false;
			pointers.clear();
		};
	});

	// Preview only the in-flight gesture on the actual image. The published
	// renderer owns its normal style; commit just once for a single Undo step.
	$effect(() => {
		const img = image;
		if (!img || !draft) return;
		const crop = frameStyle(draft);
		const position = crop ? `${crop['--crop-x']} ${crop['--crop-y']}` : '50% 50%';
		// Slideshow starts in contain mode. Match its committed cover behavior
		// while dragging too, and return to contain on Reset.
		img.style.objectFit = crop ? 'cover' : '';
		img.style.objectPosition = img.style.transformOrigin = position;
		img.style.transform = `scale(${crop?.['--crop-scale'] ?? 1})`;
		return () => {
			img.style.objectFit =
				img.style.objectPosition =
				img.style.transformOrigin =
				img.style.transform =
					'';
		};
	});

	function apply(next = frame) {
		draft = undefined;
		if (next.zoom !== saved.zoom || next.x !== saved.x || next.y !== saved.y)
			ed.setImageFrame(node, next);
	}
	const zoom = (value: number) => Math.min(maxZoom, Math.max(100, Math.round(value)));
	function move(from: ImageFrame, dx: number, dy: number) {
		if (!viewport || !image?.naturalHeight) return from;
		// Use the original dimensions, not the zoomed or rotated bounding box.
		const delta = local(dx, dy);
		return panFrame(
			from,
			image.naturalWidth / image.naturalHeight,
			image.clientWidth,
			image.clientHeight,
			delta.x,
			delta.y
		);
	}
	// Convert screen drag to image axes; invert for the pinch origin.
	function local(x: number, y: number, inverse = false) {
		const angle = (((layer?.angle ?? 0) * Math.PI) / 180) * (inverse ? -1 : 1);
		return {
			x: x * Math.cos(angle) + y * Math.sin(angle),
			y: y * Math.cos(angle) - x * Math.sin(angle)
		};
	}
	const pointers = new SvelteMap<number, PointerEvent>();
	function gesture() {
		const [a, b = a] = pointers.values();
		return {
			x: (a.clientX + b.clientX) / 2,
			y: (a.clientY + b.clientY) / 2,
			distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
			frame
		};
	}
	let start: ReturnType<typeof gesture>;
	function down(event: PointerEvent) {
		event.stopPropagation();
		if (!viewport || event.button !== 0 || pointers.size >= 2) return;
		viewport.setPointerCapture(event.pointerId);
		pointers.set(event.pointerId, event);
		start = gesture();
		dragging = true;
	}
	function drag(event: PointerEvent) {
		if (!viewport || !pointers.has(event.pointerId)) return;
		pointers.set(event.pointerId, event);
		const point = gesture();
		let dx = point.x - start.x,
			dy = point.y - start.y;
		let scale = start.frame.zoom;
		if (start.distance) {
			scale = zoom((scale * point.distance) / start.distance);
			// Pin the point between the fingers even for an off-centre pinch.
			const box = viewport.getBoundingClientRect();
			const growth = scale / start.frame.zoom - 1;
			const origin = local(
				(start.frame.x / 1000 - 0.5) * (image?.clientWidth ?? box.width),
				(start.frame.y / 1000 - 0.5) * (image?.clientHeight ?? box.height),
				true
			);
			dx -= growth * (start.x - box.left - box.width / 2 - origin.x);
			dy -= growth * (start.y - box.top - box.height / 2 - origin.y);
		}
		draft = move({ ...start.frame, zoom: scale }, dx, dy);
	}
	function end(event: PointerEvent) {
		if (!pointers.delete(event.pointerId)) return;
		if (pointers.size) start = gesture();
		else {
			dragging = false;
			apply();
		}
	}
	function key(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			finish();
			return;
		}
		// The editor leaves input shortcuts to native text fields, but a range has no history.
		if (
			event.target instanceof HTMLInputElement &&
			(event.ctrlKey || event.metaKey) &&
			['z', 'y'].includes(event.key.toLowerCase())
		) {
			event.preventDefault();
			event.stopPropagation();
			if (event.shiftKey || event.key.toLowerCase() === 'y') ed.redo();
			else ed.undo();
			return;
		}
		if (event.target !== viewport || event.metaKey || event.ctrlKey || event.altKey) return;
		const step = event.shiftKey ? 20 : 5;
		switch (event.key) {
			case 'ArrowLeft':
				apply(move(frame, -step, 0));
				break;
			case 'ArrowRight':
				apply(move(frame, step, 0));
				break;
			case 'ArrowUp':
				apply(move(frame, 0, -step));
				break;
			case 'ArrowDown':
				apply(move(frame, 0, step));
				break;
			case '+':
			case '=':
				apply({ ...frame, zoom: zoom(frame.zoom + 10) });
				break;
			case '-':
				apply({ ...frame, zoom: zoom(frame.zoom - 10) });
				break;
			default:
				return;
		}
		event.preventDefault();
		event.stopPropagation();
	}
</script>

{#if active || layer}
	<button
		bind:this={viewport}
		type="button"
		aria-label="Reposition image"
		title="Drag or use the arrow keys to reposition"
		class="reposition pointer-events-auto absolute inset-0 z-20 size-full cursor-grab touch-none rounded-[inherit] outline-offset-[-2px] select-none focus-visible:outline-2 focus-visible:outline-white active:cursor-grabbing"
		onpointerdown={down}
		onpointermove={drag}
		onlostpointercapture={end}
		onkeydown={key}
		onclick={(event) => event.stopPropagation()}
	>
		{#if dragging}
			<span class="pointer-events-none absolute inset-x-1/3 inset-y-0 border-x border-white/60"
			></span>
			<span class="pointer-events-none absolute inset-x-0 inset-y-1/3 border-y border-white/60"
			></span>
		{/if}
	</button>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		bind:this={tools}
		popover="manual"
		class="bg-base-50 text-base-950 dark:bg-base-900 dark:text-base-50 pointer-events-auto fixed inset-auto m-0 w-72 max-w-[calc(100vw-1rem)] items-center gap-2 rounded-2xl p-1.5 pl-3 shadow-lg ring-1 ring-current/10 [&:popover-open]:flex"
		onkeydown={key}
		onpointerdown={(event) => event.stopPropagation()}
		onclick={(event) => event.stopPropagation()}
	>
		<label class="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium">
			Zoom
			<input
				type="range"
				min="100"
				max={maxZoom}
				step="1"
				value={frame.zoom}
				aria-valuetext="{frame.zoom}%"
				class="accent-accent-500 h-8 min-w-0 flex-1 cursor-pointer"
				oninput={(event) => (draft = { ...frame, zoom: zoom(event.currentTarget.valueAsNumber) })}
				onchange={() => apply()}
			/>
		</label>
		<IconButton
			size="sm"
			label="Reset"
			disabled={isCentered(frame)}
			onclick={() => apply({ ...frame, ...centered })}
		>
			<Icon img={Undo2} size={16} />
		</IconButton>
		<Button size="sm" onclick={finish}>Done</Button>
	</div>
{:else}
	<button
		bind:this={trigger}
		type="button"
		aria-label="Crop image"
		title="Crop image"
		class={[
			'card-action absolute',
			positions[placement],
			!['feature', 'portrait', 'avatar'].includes(placement) && !selected && 'on-hover'
		]}
		onclick={(event) => {
			event.stopPropagation();
			ed.select(node.id);
			active = true;
		}}
	>
		<Icon img={Crop} size={16} />
	</button>
{/if}

<style>
	:global([data-node]):has(.reposition)
		:global(:is(.card-action, .card-label, [data-remove], [data-settings-button], [data-handle])) {
		display: none;
	}
</style>
