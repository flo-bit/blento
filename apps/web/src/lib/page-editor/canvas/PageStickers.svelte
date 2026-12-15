<script lang="ts">
	import { onDestroy } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { Icon, IconButton } from '@atmo-dev/kit';
	import {
		BringToFront,
		SendToBack,
		Pin,
		PinOff,
		RotateCw,
		MoveDiagonal,
		X
	} from '@sketchyicons/svelte';
	import StickerLayer from '#lib/atmo/view/StickerLayer.svelte';
	import {
		clamp,
		place,
		type PlacedSticker,
		type Point,
		type Pose,
		type StickerTarget as Target,
		type Rect
	} from '#lib/page/stickers.ts';
	import { cellStyle } from '#lib/page/safe.ts';
	import { setSticker } from '../stickers.ts';
	import {
		alignSticker,
		dropSticker,
		moveSticker,
		peelSticker,
		stickerGuides,
		stickerUnder as under,
		settleSticker
	} from './sticker-drag.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let { ed, stickers, phone }: { ed: EditorState; stickers: PlacedSticker[]; phone: boolean } =
		$props();
	let draft = $state.raw<{ id: string; pose: Pose }>();
	let cancel: (() => void) | undefined;
	let dragged = false;
	// Unpinned by hand here: moving it around the same card must not pin it again.
	const released = new SvelteSet<string>();
	let marker = $state<HTMLSpanElement>();
	let visible = $state({ top: 0, bottom: Infinity });
	function measure() {
		const root = marker?.parentElement;
		if (!root) return;
		const rect = root.getBoundingClientRect();
		const scale = rect.width / root.offsetWidth || 1;
		visible = {
			top: Math.max(0, (56 - rect.top) / scale),
			bottom: Math.min(root.offsetHeight, (window.innerHeight - rect.top) / scale)
		};
	}
	$effect(() => {
		if (ed.selected && marker) measure();
	});
	function handles(p: Pose, c: Point, page: Rect) {
		const a = (p.angle * Math.PI) / 180,
			cos = Math.cos(a),
			sin = Math.sin(a),
			r = p.size / 2;
		const top = Math.max(19, visible.top + 19),
			bottom = Math.min(page.height - 19, visible.bottom - 19);
		function handle(x: number, y: number) {
			return {
				x: clamp(c.x + x * cos - y * sin, 19, page.width - 19),
				y: clamp(c.y + x * sin + y * cos, top, bottom)
			};
		}
		const edge = (Math.abs(cos) + Math.abs(sin)) * r;
		const show = c.y + edge > visible.top && c.y - edge < visible.bottom;
		// Follow the outline. For tiny artwork or corners clipped by the viewport,
		// fan out just the colliding controls. Keep the centre free to drag.
		const used = [c];
		function spot(x: number, y: number) {
			const point = handle(x, y);
			const fits = (q: Point) => used.every((p) => Math.hypot(p.x - q.x, p.y - q.y) >= 36);
			if (!fits(point)) {
				for (const distance of [38, 54, 76, 96]) {
					const nearby = Array.from({ length: 16 }, (_, i) => ({
						x: clamp(point.x + distance * Math.cos((i * Math.PI) / 8), 19, page.width - 19),
						y: clamp(point.y + distance * Math.sin((i * Math.PI) / 8), top, bottom)
					})).find(fits);
					if (nearby) {
						Object.assign(point, nearby);
						break;
					}
				}
			}
			used.push(point);
			return point;
		}
		const d = Math.max(28, r);
		return {
			show,
			rotate: spot(0, -d - 29),
			resize: spot(d, d),
			remove: spot(-d, -d),
			layer: spot(d, -d),
			pin: spot(-d, d)
		};
	}
	const corner =
		'ring-accent-500 pointer-events-auto absolute z-[22] size-8! -translate-x-1/2 -translate-y-1/2 rounded-full! bg-white! text-zinc-900! shadow-md ring-1 dark:bg-zinc-800! dark:text-white!';
	function location(point: Point) {
		return cellStyle({ left: `${point.x}px`, top: `${point.y}px` });
	}
	onDestroy(() => cancel?.());
	const turn = (angle: number) => ((Math.round(angle) + 540) % 360) - 180;
	function gesture(
		event: PointerEvent,
		mode: 'move' | 'rotate' | 'resize',
		id: string,
		p: Pose,
		center: Point,
		layout: () => { page: Rect; targets: Target[] }
	) {
		if (event.button !== 0 || !event.isPrimary || cancel) return;
		event.preventDefault();
		event.stopPropagation();
		const el = event.currentTarget as HTMLButtonElement;
		const root = el.closest<HTMLElement>('[data-atmo-site]')!;
		// Focusing can commit a pending field edit, replacing the document. Take
		// the history guard after blur, not before that unrelated edit.
		el.focus({ preventScroll: true });
		ed.select(id);
		const original = ed.find(id)?.node;
		const from = ed.open;
		const device = ed.arrangement;
		el.setPointerCapture(event.pointerId);
		dragged = false;
		const start = local(event);
		const stay = released.has(id) ? under(center, layout().targets)?.id : undefined;
		let guides: ReturnType<typeof stickerGuides> | undefined;
		let peel: Animation | undefined;
		const controller = new AbortController();
		let last = event;
		let frame = 0;
		function local(e: PointerEvent) {
			const rect = root.getBoundingClientRect();
			const scale = rect.width / root.offsetWidth;
			return {
				x: (e.clientX - rect.left) / scale,
				y: (e.clientY - rect.top) / scale
			};
		}
		function update() {
			const pt = local(last);
			const dx = pt.x - start.x,
				dy = pt.y - start.y;
			if (!draft && Math.hypot(last.clientX - event.clientX, last.clientY - event.clientY) < 3)
				return;
			const { page, targets } = layout();
			let pose: Pose;
			if (mode === 'move') {
				if (!draft) peel = peelSticker(id);
				const aligned = alignSticker(
					{ x: center.x + dx, y: center.y + dy },
					p.size,
					p.angle,
					page,
					targets,
					last.altKey ? -1 : 5
				);
				(guides ??= stickerGuides(root)).show(aligned);
				// Alt places by hand: no snapping and no sticking to the card below.
				pose = last.altKey
					? moveSticker(
							p,
							aligned.point,
							page,
							targets.find((t) => t.id === p.anchor?.id)
						)
					: dropSticker(p, aligned.point, page, targets, stay);
			} else if (mode === 'rotate') {
				const delta =
					Math.atan2(pt.y - center.y, pt.x - center.x) -
					Math.atan2(start.y - center.y, start.x - center.x);
				const angle = turn(p.angle + (delta * 180) / Math.PI);
				pose = { ...p, angle: last.shiftKey ? Math.round(angle / 15) * 15 : angle };
			} else {
				const distance = (q: Point) => Math.hypot(q.x - center.x, q.y - center.y);
				pose = {
					...p,
					size: clamp(p.size + 2 * (distance(pt) - distance(start)), 32, Math.min(page.width, 480))
				};
			}
			draft = { id, pose };
		}
		function scroll() {
			frame = 0;
			const dy = last.clientY < 90 ? -10 : last.clientY > window.innerHeight - 42 ? 10 : 0;
			if (!dy) return;
			const before = window.scrollY;
			window.scrollBy(0, dy);
			if (before !== window.scrollY) {
				update();
				frame = requestAnimationFrame(scroll);
			}
		}
		function move(e: PointerEvent) {
			if (e.pointerId !== event.pointerId) return;
			last = e;
			update();
			if (mode === 'move' && !frame && draft) frame = requestAnimationFrame(scroll);
		}
		function end(e: PointerEvent) {
			if (e.pointerId !== event.pointerId) return;
			if (
				e.type === 'pointerup' &&
				ed.open === from &&
				ed.arrangement === device &&
				ed.find(id)?.node === original &&
				ed.selected === id
			) {
				last = e;
				update();
				if (draft) {
					setSticker(ed, id, draft.pose);
					if (mode === 'move') {
						if (p.anchor && !draft.pose.anchor) ed.say('Unpinned. Stays on the page.');
						settleSticker(id);
					}
				}
			}
			stop();
		}
		function stop() {
			cancelAnimationFrame(frame);
			guides?.remove();
			// A cancelled drag can still synthesize a click on its original handle.
			if (draft) dragged = true;
			peel?.cancel();
			controller.abort();
			cancel = undefined;
			draft = undefined;
		}
		cancel = stop;
		// Capture can be transferred as selection mounts its handles. Don't lose
		// the first drag or leave a stale gesture when the window loses focus.
		const options = { capture: true, signal: controller.signal };
		window.addEventListener('pointermove', move, options);
		window.addEventListener('pointerup', end, options);
		window.addEventListener('pointercancel', end, options);
		window.addEventListener('blur', stop, { signal: controller.signal });
	}
	function key(
		e: KeyboardEvent,
		id: string,
		p: Pose,
		center: Point,
		page: Rect,
		targets: Target[]
	) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		const by = e.shiftKey ? 10 : 1;
		if (e.key === 'Delete' || e.key === 'Backspace') {
			e.preventDefault();
			ed.remove(id);
			return;
		}
		const dx = e.key === 'ArrowRight' ? by : e.key === 'ArrowLeft' ? -by : 0;
		const dy = e.key === 'ArrowDown' ? by : e.key === 'ArrowUp' ? -by : 0;
		if (!dx && !dy) return;
		e.preventDefault();
		ed.select(id);
		const point = { x: center.x + dx * Math.max(1, page.width / 1000), y: center.y + dy };
		const next = moveSticker(
			p,
			point,
			page,
			targets.find((t) => t.id === p.anchor?.id)
		);
		setSticker(ed, id, next, 'move');
		if (p.anchor && !next.anchor) ed.say('Unpinned. Stays on the page.');
	}
</script>

<svelte:window
	onscroll={measure}
	onresize={measure}
	onkeydown={(e) => {
		if (e.key === 'Escape') cancel?.();
	}}
/>
<span hidden bind:this={marker}></span>
<StickerLayer {stickers} {phone} {draft} selected={ed.selected}>
	{#snippet controls(id, p, center, page, targets)}
		{@const active = ed.selected === id}
		{@const target = active
			? p.anchor
				? targets.find((t) => t.id === p.anchor?.id)
				: under(center, targets)
			: undefined}
		{@const pinLabel = p.anchor
			? 'Unpin sticker'
			: target?.photo
				? 'Pin to photo'
				: target?.card
					? 'Pin to card'
					: 'Pin to section'}
		{@const size = p.size}
		<button
			type="button"
			data-node={id}
			data-page-sticker={id}
			aria-label="Move sticker"
			title="Drag or use arrow keys to move. Hold Alt to place freely."
			aria-pressed={active}
			class={[
				'outline-accent-500 absolute -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-lg outline-offset-2 hover:outline-1 focus-visible:outline-2 active:cursor-grabbing',
				active ? 'z-[19] outline-2' : p.behind ? '-z-[1]' : 'z-[16]',
				'pointer-events-auto'
			]}
			style={cellStyle({
				left: `${center.x}px`,
				top: `${center.y}px`,
				width: `${size}px`,
				height: `${size}px`,
				'--angle': p.angle
			})}
			onclick={(e) => {
				e.stopPropagation();
				if (!e.detail) ed.select(id);
			}}
			onkeydown={(e) => key(e, id, p, center, page, targets)}
			onpointerdown={(e) => gesture(e, 'move', id, p, center, () => ({ page, targets }))}
		></button>
		{#if active}
			{@const tools = handles(p, center, page)}
			{#if target && tools.show}
				<span
					aria-hidden="true"
					data-sticker-target={target.id}
					class="border-accent-500 pointer-events-none absolute z-[14] rounded-lg border border-dashed ring-1 ring-white/60"
					style={cellStyle({
						left: `${target.left}px`,
						top: `${target.top}px`,
						width: `${target.width}px`,
						height: `${target.height}px`
					})}
				></span>
			{/if}
			<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
			<div class="contents" onclick={(e) => e.stopPropagation()}>
				<IconButton
					label="Rotate sticker"
					title="Drag to rotate or click for 15°. Shift-click to turn back."
					style={location(tools.rotate)}
					class={[corner, 'cursor-grab touch-none', !tools.show && !draft && 'invisible']}
					onpointerdown={(e) => gesture(e, 'rotate', id, p, center, () => ({ page, targets }))}
					onclick={(e) => {
						if (!e.detail || !dragged)
							setSticker(ed, id, { ...p, angle: turn(p.angle + (e.shiftKey ? -15 : 15)) });
					}}
				>
					<Icon img={RotateCw} size={18} />
				</IconButton>
				<IconButton
					label="Resize sticker"
					title="Drag to resize or click to enlarge. Shift-click to shrink."
					style={location(tools.resize)}
					class={[corner, 'cursor-nwse-resize touch-none', !tools.show && !draft && 'invisible']}
					onpointerdown={(e) => gesture(e, 'resize', id, p, center, () => ({ page, targets }))}
					onclick={(e) => {
						if (!e.detail || !dragged)
							setSticker(ed, id, { ...p, size: clamp(p.size + (e.shiftKey ? -12 : 12), 32, 480) });
					}}
				>
					<Icon img={MoveDiagonal} size={18} />
				</IconButton>
				{#if tools.show && !draft}
					<IconButton
						label="Remove sticker"
						title="Remove sticker"
						class={[corner, 'hover:text-red-500!']}
						style={location(tools.remove)}
						onclick={() => ed.remove(id)}
					>
						<Icon img={X} size={18} />
					</IconButton>
					{#if target || p.anchor}
						{@const subject = target?.photo ? 'photo' : target?.card ? 'card' : 'section'}
						<IconButton
							label={pinLabel}
							title={p.anchor ? 'Unpin and stay on the page' : `Move with this ${subject}`}
							aria-pressed={!!p.anchor}
							class={[
								corner,
								p.anchor &&
									'bg-accent-500! text-accent-950! dark:bg-accent-500! dark:text-accent-950!'
							]}
							style={location(tools.pin)}
							onclick={() => {
								if (p.anchor) released.add(id);
								else released.delete(id);
								setSticker(ed, id, place(p, center, page, p.anchor ? undefined : target));
								ed.say(
									p.anchor ? 'Unpinned. Stays on the page.' : `Pinned. Moves with this ${subject}.`
								);
							}}
						>
							<Icon img={p.anchor ? PinOff : Pin} size={17} />
						</IconButton>
					{/if}
					<IconButton
						label={p.behind ? 'Bring in front' : 'Send behind content'}
						title={p.behind ? 'Bring in front' : 'Send behind content'}
						class={corner}
						style={location(tools.layer)}
						onclick={() => {
							setSticker(ed, id, { ...p, behind: !p.behind });
							if (!p.behind) ed.say('Behind content. Find it in Add → Sticker.');
						}}
					>
						<Icon img={p.behind ? BringToFront : SendToBack} size={18} />
					</IconButton>
				{/if}
			</div>
		{/if}
	{/snippet}
</StickerLayer>

<style>
	[data-page-sticker] {
		rotate: calc(var(--angle) * 1deg);
	}
	/* A finger still finds the smallest sticker. Handles sit above this area. */
	[data-page-sticker]::after {
		content: '';
		position: absolute;
		inset: min(0px, (100% - 44px) / 2);
	}
</style>
