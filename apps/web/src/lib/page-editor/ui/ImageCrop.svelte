<script lang="ts">
	import { Button, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { cellStyle, safeSrc } from '#lib/page/safe.ts';
	import {
		centered,
		frameStyle,
		imageRatios,
		isCentered,
		maxZoom,
		panFrame,
		readFrame,
		type ImageFrame
	} from '#lib/page/image-frame.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let {
		ed,
		node,
		grid,
		ratiosOnly = false
	}: { ed: EditorState; node: PageNode; grid: boolean; ratiosOnly?: boolean } = $props();
	const ratios = [
		['original', 'Original', 'Original'],
		['square', 'Square', 'Square'],
		['landscape', 'Landscape', '16:9'],
		['portrait', 'Portrait', '4:5'],
		['banner', 'Banner', '3:1']
	] as const;
	let saved = $derived(readFrame(node.style));
	let frame = $derived(saved);
	let src = $state<string>();
	let natural = $state(1);
	let cell = $state(1);
	let aspect = $derived(grid ? cell : imageRatios[frame.ratio] || natural);
	let movable = $derived(frame.zoom > 100 || Math.abs(natural - aspect) > 0.001);
	let viewport = $state<HTMLButtonElement>();
	let dragging = $state(false);

	// Use the very same source as the canvas (including pending files and PDS
	// SVGs), and measure the actual Grid cell, not a ratio of grid units.
	$effect(() => {
		const card = document.querySelector<HTMLElement>(
			`[data-node="${CSS.escape(node.id)}"] .card-inner`
		);
		const image = card?.querySelector<HTMLImageElement>('img.object-cover');
		if (!card || !image) return;
		if (ratiosOnly && image.naturalHeight) natural = image.naturalWidth / image.naturalHeight;
		src = image.src;
		if (!grid) return;
		const observer = new ResizeObserver(([{ contentRect }]) => {
			if (contentRect.width && contentRect.height) cell = contentRect.width / contentRect.height;
		});
		observer.observe(card);
		return () => observer.disconnect();
	});

	// Only commit the finished gesture. The local preview can update every frame
	// without filling undo history or writing intermediate drafts.
	function apply(next: ImageFrame) {
		if (
			next.ratio !== saved.ratio ||
			next.zoom !== saved.zoom ||
			next.x !== saved.x ||
			next.y !== saved.y
		)
			ed.setImageFrame(node, next);
	}
	function zoom(value: number) {
		frame = { ...frame, zoom: Math.min(maxZoom, Math.max(100, Math.round(value))) };
	}
	function move(from: ImageFrame, dx: number, dy: number) {
		if (!viewport) return;
		const { width, height } = viewport.getBoundingClientRect();
		frame = panFrame(from, natural, width, height, dx, dy);
	}
	type Point = { clientX: number; clientY: number };
	const pointers: Record<number, Point> = {};
	function gesture() {
		const [a, b = a] = Object.values(pointers);
		return {
			x: (a.clientX + b.clientX) / 2,
			y: (a.clientY + b.clientY) / 2,
			distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
			frame
		};
	}
	let start: ReturnType<typeof gesture>;
	function down(event: PointerEvent) {
		if (event.button !== 0 || Object.keys(pointers).length >= 2) return;
		viewport?.setPointerCapture(event.pointerId);
		pointers[event.pointerId] = event;
		start = gesture();
		dragging = true;
	}
	function drag(event: PointerEvent) {
		if (!pointers[event.pointerId]) return;
		pointers[event.pointerId] = event;
		const point = gesture();
		let dx = point.x - start.x;
		let dy = point.y - start.y;
		if (start.distance && viewport) {
			zoom((start.frame.zoom * point.distance) / start.distance);
			// Keep the point between the fingers under them, even off-center.
			const box = viewport.getBoundingClientRect();
			const growth = frame.zoom / start.frame.zoom - 1;
			dx -= growth * (start.x - box.left - (box.width * start.frame.x) / 1000);
			dy -= growth * (start.y - box.top - (box.height * start.frame.y) / 1000);
		}
		move({ ...start.frame, zoom: frame.zoom }, dx, dy);
	}
	function end(event: PointerEvent) {
		if (!pointers[event.pointerId]) return;
		delete pointers[event.pointerId];
		if (Object.keys(pointers).length) start = gesture();
		else {
			dragging = false;
			apply(frame);
		}
	}
	function key(event: KeyboardEvent) {
		const step = event.shiftKey ? 20 : 5;
		switch (event.key) {
			case 'ArrowLeft':
				move(frame, -step, 0);
				break;
			case 'ArrowRight':
				move(frame, step, 0);
				break;
			case 'ArrowUp':
				move(frame, 0, -step);
				break;
			case 'ArrowDown':
				move(frame, 0, step);
				break;
			case '+':
			case '=':
				zoom(frame.zoom + 10);
				break;
			case '-':
				zoom(frame.zoom - 10);
				break;
			default:
				return;
		}
		event.preventDefault();
		event.stopPropagation();
		apply(frame);
	}
</script>

<div class="grid gap-2">
	{#if !grid}
		<ToggleGroup
			aria-label="Aspect ratio"
			class="grid w-full grid-cols-5 gap-0 p-1"
			bind:value={
				() => frame.ratio,
				(value) => {
					const choice = ratios.find(([id]) => id === value);
					if (choice) apply({ ...frame, ratio: choice[0] });
				}
			}
		>
			{#each ratios as [id, name, label] (id)}
				<ToggleGroupItem
					value={id}
					title={name}
					aria-label={name}
					class="flex h-12 min-w-0 flex-col gap-1 px-0 text-[.6875rem] font-medium"
				>
					<span class="grid h-4 place-items-center" aria-hidden="true">
						<span
							class={[
								'rounded-[3px] border-[1.5px] border-current',
								id === 'original' && 'border-dashed'
							]}
							style:width="{Math.min(23, 16 * (imageRatios[id] || natural))}px"
							style:aspect-ratio={imageRatios[id] || natural}
						></span>
					</span>
					{label}
				</ToggleGroupItem>
			{/each}
		</ToggleGroup>
	{/if}
	{#if !ratiosOnly}
		<div class="flex h-7 items-center justify-between">
			<span class="text-sm font-medium">{movable ? 'Drag to reposition' : 'Zoom to crop'}</span>
			<Button
				size="sm"
				variant="ghost"
				class="-mr-2 h-7 px-2 text-xs"
				disabled={isCentered(frame)}
				onclick={() => apply({ ...frame, ...centered })}
			>
				Reset
			</Button>
		</div>
		<div
			class="bg-base-100 dark:bg-base-950/60 [container-type:size] grid h-[min(22dvh,12rem)] place-items-center overflow-hidden rounded-xl"
		>
			<button
				type="button"
				aria-label="Reposition image"
				title="Drag or use the arrow keys to reposition"
				bind:this={viewport}
				class={[
					'focus-visible:outline-accent-500 relative touch-none overflow-hidden rounded-lg outline-offset-[-2px] select-none focus-visible:outline-2',
					movable && 'cursor-grab active:cursor-grabbing'
				]}
				style:aspect-ratio={aspect}
				style:width="min(100cqw, {100 * aspect}cqh)"
				onpointerdown={down}
				onpointermove={drag}
				onlostpointercapture={end}
				onkeydown={key}
			>
				<img
					class="atmo-framed-image pointer-events-none absolute inset-0 size-full object-cover"
					src={safeSrc(src)}
					alt=""
					draggable="false"
					style={cellStyle(frameStyle(frame) ?? {})}
					onload={({ currentTarget: img }) => {
						if (img instanceof HTMLImageElement && img.naturalHeight)
							natural = img.naturalWidth / img.naturalHeight;
					}}
				/>
				{#if dragging}
					<span class="pointer-events-none absolute inset-x-1/3 inset-y-0 border-x border-white/60"
					></span>
					<span class="pointer-events-none absolute inset-x-0 inset-y-1/3 border-y border-white/60"
					></span>
				{/if}
			</button>
		</div>
		<label class="flex min-h-9 items-center gap-3 text-xs font-medium">
			Zoom
			<input
				type="range"
				aria-label="Zoom"
				class="accent-accent-500 h-8 min-w-0 flex-1 cursor-pointer"
				min="100"
				max={maxZoom}
				step="1"
				value={frame.zoom}
				aria-valuetext="{frame.zoom}%"
				oninput={(event) => zoom(event.currentTarget.valueAsNumber)}
				onchange={() => apply(frame)}
			/>
			<span class="w-9 text-right tabular-nums">{frame.zoom}%</span>
		</label>
	{/if}
</div>
