<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import type { Snippet } from 'svelte';
	import {
		RotateCw,
		MoveDiagonal2,
		Move,
		LockOpen,
		X,
		Crop,
		Check,
		Ellipsis
	} from '@sketchyicons/svelte';
	import type { Leaf } from '#lib/page/types.ts';
	import { clamp, place, snap, turn, type Piece } from './scene.ts';
	import Art, { typeField } from './Art.svelte';
	let {
		pieces,
		items,
		ratio,
		background,
		selected,
		select,
		patch,
		remove,
		inspect,
		cropping,
		toggleCrop,
		current,
		placeFile,
		crop,
		editText
	}: {
		pieces: Piece[];
		items: (Leaf | null | undefined)[];
		ratio: number;
		background: string;
		selected?: Piece;
		crop?: Snippet<[Piece, () => HTMLImageElement | null]>;
		select: (key?: string) => void;
		patch: (p: Piece, delta: Partial<Piece>, typing?: string) => void;
		remove: (p: Piece) => void;
		inspect: (p: Piece) => void;
		cropping: boolean;
		toggleCrop: () => void;
		current: boolean;
		placeFile: (file: File, point?: { x: number; y: number }) => void;
		editText: (p: Piece, value: string) => void;
	} = $props();
	type Mode = 'move' | 'resize' | 'rotate';
	type Handle = Mode | 'lock' | 'remove' | 'crop' | 'details';
	let stage: HTMLDivElement;
	let stageWidth = $state(0),
		stageHeight = $state(0),
		layerHeight = $state(0);
	// Use the unrotated mirror's height: photos and wrapping text need not be square.
	function handles(p: Piece) {
		const theta = (p.angle * Math.PI) / 180;
		const cos = Math.cos(theta),
			sin = Math.sin(theta);
		const w = (p.width * stageWidth) / 2000,
			h = layerHeight / 2;
		const points: { mode: Handle; x: number; y: number }[] = [];
		function add(mode: Handle, dx: number, dy: number) {
			const x = clamp((p.x * stageWidth) / 1000 + dx * cos - dy * sin, 17, stageWidth - 17);
			const y = clamp((p.y * stageHeight) / 1000 + dx * sin + dy * cos, 17, stageHeight - 17);
			// At a corner, use the nearest free spot beside the other 40px hit targets.
			const free = (a: number, b: number) =>
				!points.some((pt) => Math.abs(pt.x - a) < 40 && Math.abs(pt.y - b) < 40);
			let point = { mode, x, y };
			if (!free(x, y)) {
				let best = Infinity;
				const xs = [x, ...points.flatMap((pt) => [pt.x - 40, pt.x + 40])];
				const ys = [y, ...points.flatMap((pt) => [pt.y - 40, pt.y + 40])];
				for (const a of xs)
					for (const b of ys) {
						if (a < 17 || a > stageWidth - 17 || b < 17 || b > stageHeight - 17) continue;
						const distance = Math.hypot(a - x, b - y);
						if (distance < best && free(a, b)) {
							point = { mode, x: a, y: b };
							best = distance;
						}
					}
			}
			points.push(point);
		}
		if (cropping) add('crop', -w, -h);
		else if (p.locked) add('lock', 0, -h - 22);
		else {
			add('resize', w, h);
			add('rotate', 0, -h - 22);
			// Tiny objects may be completely covered by their corner hit targets.
			if (p.kind === 'type' || (w < 24 && h < 24)) add('move', -w - 22, 0);
			add('remove', w, -h);
			if (p.kind === 'photo' && !p.sticker) add('crop', -w, -h);
			add('details', -w, p.kind === 'type' ? h + 22 : h);
		}
		return points;
	}
	let gesture:
		| {
				id: number;
				piece: Piece;
				mode: Mode;
				startX: number;
				startY: number;
				cx: number;
				cy: number;
				width: number;
				height: number;
				layerDiagonal: number;
		  }
		| undefined;
	let live = $state.raw<Piece>();
	let vertical = $state<number>(),
		horizontal = $state<number>();
	const active = $derived(live ?? selected);
	function photo(key: string) {
		return stage?.querySelector<HTMLImageElement>(`[data-piece="${CSS.escape(key)}"] img`);
	}
	function focus(key: string) {
		stage
			.querySelector<HTMLElement>(`[data-piece="${CSS.escape(key)}"]`)
			?.focus({ preventScroll: true });
	}
	function down(e: PointerEvent, p: Piece, mode: Mode) {
		if (e.button !== 0 || gesture || !e.isPrimary) return;
		select(p.key);
		if (p.locked) return;
		const { left, top, width, height } = stage.getBoundingClientRect();
		const el = e.currentTarget as HTMLButtonElement;
		el.setPointerCapture(e.pointerId);
		gesture = {
			piece: p,
			id: e.pointerId,
			mode,
			startX: e.clientX,
			startY: e.clientY,
			cx: left + (p.x * width) / 1000,
			cy: top + (p.y * height) / 1000,
			width,
			height,
			layerDiagonal: Math.hypot((p.width * width) / 1000, layerHeight)
		};
	}
	function move(e: PointerEvent) {
		if (!gesture || gesture.id !== e.pointerId) return;
		const { piece: p, mode, cx, cy, startX, startY, width, height } = gesture;
		const dx = e.clientX - startX,
			dy = e.clientY - startY;
		if (!live && Math.hypot(dx, dy) < 3) return;
		if (mode === 'move') {
			const others = pieces.filter((k) => k.key !== p.key);
			const x = snap(
				p.x + (dx * 1000) / width,
				[500, ...others.map((k) => k.x)],
				e.altKey ? 0 : 5000 / width
			);
			const y = snap(
				p.y + (dy * 1000) / height,
				[500, ...others.map((k) => k.y)],
				e.altKey ? 0 : 5000 / height
			);
			vertical = x.guide;
			horizontal = y.guide;
			live = { ...p, x: x.position, y: y.position };
		} else if (mode === 'resize') {
			const delta =
				Math.hypot(e.clientX - cx, e.clientY - cy) - Math.hypot(startX - cx, startY - cy);
			live = {
				...p,
				width: clamp(p.width + (2 * p.width * delta) / gesture.layerDiagonal, 60, 1800)
			};
		} else {
			const angle =
				p.angle +
				((Math.atan2(e.clientY - cy, e.clientX - cx) - Math.atan2(startY - cy, startX - cx)) *
					180) /
					Math.PI;
			const stop = Math.round(angle / 15) * 15;
			live = { ...p, angle: turn(e.shiftKey || Math.abs(angle - stop) < 3 ? stop : angle) };
		}
	}
	function finish(e?: PointerEvent) {
		if (e && gesture?.id !== e.pointerId) return;
		if (e?.type === 'pointerup' && gesture && live && selected?.key === live.key) {
			const { x, y, width, angle } = live;
			patch(gesture.piece, { x, y, width, angle });
		}
		gesture = live = vertical = horizontal = undefined;
	}
	function menuKey(e: KeyboardEvent, p: Piece) {
		if (p.locked || !(e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) return false;
		e.preventDefault();
		e.stopPropagation();
		inspect(p);
		return true;
	}
	function keys(e: KeyboardEvent, p: Piece) {
		if (menuKey(e, p)) return;
		if (e.key === 'Escape') {
			finish();
			select();
			e.preventDefault();
			return;
		}
		if (e.metaKey || e.ctrlKey || p.locked) return;
		const step = e.shiftKey ? 30 : 3;
		const delta: Record<string, Partial<Piece>> = {
			ArrowUp: { y: Math.max(p.y - step, 0) },
			ArrowDown: { y: Math.min(p.y + step, 1000) },
			ArrowLeft: { x: Math.max(p.x - step, 0) },
			ArrowRight: { x: Math.min(p.x + step, 1000) },
			'[': { angle: turn(p.angle - (e.shiftKey ? 15 : 1)) },
			']': { angle: turn(p.angle + (e.shiftKey ? 15 : 1)) },
			'+': { width: Math.min(p.width + step * 3, 1800) },
			'-': { width: Math.max(60, p.width - step * 3) }
		};
		if (e.key === 'Backspace' || e.key === 'Delete') remove(p);
		else if (Object.hasOwn(delta, e.key)) patch(p, delta[e.key], `nudge:${p.key}`);
		else if (e.key === 'Enter' && p.kind === 'type') focus(p.key);
		else return;
		e.preventDefault();
		e.stopPropagation();
	}
	function drop(e: DragEvent) {
		e.preventDefault();
		e.stopPropagation();
		const file = e.dataTransfer?.files[0];
		if (!file) return;
		const r = stage.getBoundingClientRect();
		placeFile(file, {
			x: clamp(((e.clientX - r.left) * 1000) / r.width, 0, 1000),
			y: clamp(((e.clientY - r.top) * 1000) / r.height, 0, 1000)
		});
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (pointer capture delegates from buttons) -->
<div
	class="stage"
	class:current
	oncontextmenu={(e) => {
		// Touch text selection opens its own copy/paste menu, including on Select All.
		if (e.target instanceof HTMLTextAreaElement && 'pointerType' in e && e.pointerType === 'touch')
			return;
		const key = (e.target as Element).closest<HTMLElement>('[data-piece]')?.dataset.piece;
		const p = pieces.find((item) => item.key === key);
		if (!p || p.locked || cropping) return;
		e.preventDefault();
		e.stopPropagation();
		finish();
		inspect(p);
	}}
	bind:this={stage}
	bind:clientWidth={stageWidth}
	bind:clientHeight={stageHeight}
	style:aspect-ratio={ratio}
	style:--sheet-ratio={ratio}
	style:background-color={background}
	onpointerdown={(e) => {
		if (e.target === stage) select();
	}}
	onpointermove={move}
	onpointerup={finish}
	onpointercancel={finish}
	onlostpointercapture={finish}
	ondragover={(e) => e.preventDefault()}
	ondrop={drop}
>
	{#if !pieces.length}<div class="dots"></div>{/if}
	{#each pieces as original, i (original.key)}
		{@const p = live?.key === original.key ? live : original}
		{#if p.kind === 'type' && !p.locked}
			<div class="writing" style={place(p)}>
				{@render typeField(p, items[p.slot], {
					'aria-label': `Layer text ${i + 1}`,
					onfocus: () => select(p.key),
					onclick: () => select(p.key),
					oninput: (e) => editText(p, e.currentTarget.value),
					onkeydown: (e) => {
						if (e.isComposing) e.stopPropagation();
						else if (menuKey(e, p)) return;
						else if (e.key === 'Escape') {
							e.preventDefault();
							e.currentTarget.blur();
							select();
						}
					}
				})}
			</div>
		{:else}
			<button
				class="object"
				class:locked={p.locked}
				data-piece={p.key}
				aria-label={`${p.kind} layer ${i + 1}`}
				aria-pressed={p.key === selected?.key}
				aria-keyshortcuts={p.locked ? undefined : 'Shift+F10'}
				style={place(p)}
				onfocus={() => select(p.key)}
				onclick={() => select(p.key)}
				onpointerdown={(e) => down(e, p, 'move')}
				onkeydown={(e) => keys(e, p)}
			>
				<Art piece={p} leaf={items[p.slot]} editing />
			</button>
		{/if}
	{/each}
	{#if vertical !== undefined}<span class="guide v" style:left={`${vertical / 10}%`}></span>{/if}
	{#if horizontal !== undefined}<span class="guide h" style:top={`${horizontal / 10}%`}></span>{/if}
	{#if active}
		{@const p = active}
		<div class="handles" style={place(p)} bind:clientHeight={layerHeight}>
			{#if p.kind === 'type' && !p.locked}
				{@render typeField(p, items[p.slot])}
			{:else}
				<div class="invisible" aria-hidden="true">
					<Art piece={p} leaf={items[p.slot]} editing />
				</div>
				{#if p.kind === 'photo' && !p.sticker && !p.locked}
					{@render crop?.(p, () => photo(p.key))}
				{/if}
			{/if}
		</div>
		{#each handles(p) as { mode, x, y } (mode)}
			<button
				class="handle"
				aria-label={{
					lock: 'Unlock layer',
					remove: 'Delete layer',
					crop: cropping ? 'Done' : 'Crop image',
					details: 'Layer details',
					rotate: 'Rotate layer',
					resize: 'Resize layer',
					move: 'Move layer'
				}[mode]}
				data-action={mode}
				style:left={`${x}px`}
				style:top={`${y}px`}
				onkeydown={(e) => {
					if (mode === 'move') keys(e, p);
				}}
				onpointerdown={(e) => {
					if (mode === 'move' || mode === 'rotate' || mode === 'resize') down(e, p, mode);
				}}
				onclick={(e) => {
					if (mode === 'lock') patch(p, { locked: false });
					else if (mode === 'remove') remove(p);
					else if (mode === 'details') inspect(p);
					else if (mode === 'crop') toggleCrop();
					else if (mode === 'move') {
						if (!e.detail) focus(p.key);
					} else if (!e.detail)
						patch(
							p,
							mode === 'rotate'
								? { angle: turn(p.angle + 15) }
								: { width: clamp(p.width + (e.shiftKey ? -40 : 40), 60, 1800) }
						);
				}}
			>
				<Icon
					img={{
						lock: LockOpen,
						rotate: RotateCw,
						resize: MoveDiagonal2,
						move: Move,
						remove: X,
						details: Ellipsis,
						crop: cropping ? Check : Crop
					}[mode]}
					size={16}
				/>
			</button>
		{/each}
	{/if}
</div>

<style>
	.stage {
		container-type: inline-size;
		position: relative;
		flex: 1;
		min-width: 0;
		margin-inline: auto;
		overflow: hidden;
		isolation: isolate;
		user-select: none;
		outline: 1px solid #8884;
		outline-offset: -1px;
	}
	.dots {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: radial-gradient(circle, #8885 1px, transparent 1.25px) center/18px 18px;
	}
	.object,
	.writing,
	.handles {
		container-type: inline-size;
		display: block;
		position: absolute;
	}
	.writing :global(textarea) {
		-webkit-user-select: text;
		user-select: text;
	}
	.object {
		touch-action: none;
		cursor: grab;
	}
	.object :global(*) {
		pointer-events: none;
	}
	.object:active {
		cursor: grabbing;
	}
	.locked {
		cursor: pointer;
		touch-action: pan-y;
	}
	.handles {
		pointer-events: none;
		outline: 2px solid #6366f1;
		box-shadow: 0 0 0 3px #fff9;
	}
	.handle:is(
		[data-action='lock'],
		[data-action='details'],
		[data-action='remove'],
		[data-action='crop']
	) {
		cursor: pointer;
	}
	.stage:not(:only-child).current {
		outline: 2px solid #6366f1;
		outline-offset: -2px;
	}
	@media (prefers-reduced-motion: no-preference) {
		.object {
			animation: paste 220ms ease-out;
		}
		@keyframes paste {
			from {
				opacity: 0.4;
				scale: 1.06;
			}
		}
	}
	.handle {
		display: grid;
		place-items: center;
		position: absolute;
		transform: translate(-50%, -50%);
		width: 30px;
		height: 30px;
		border-radius: 50%;
		background: white;
		color: #27272a;
		box-shadow: 0 1px 5px #0003;
		border: 1.5px solid #6366f1;
		touch-action: none;
		cursor: grab;
	}
	.handle:before {
		content: '';
		position: absolute;
		inset: -5px;
	}
	.guide {
		pointer-events: none;
		position: absolute;
		background: #6366f1;
	}
	.v {
		inset-block: 0;
		width: 1px;
	}
	.h {
		inset-inline: 0;
		height: 1px;
	}
</style>
