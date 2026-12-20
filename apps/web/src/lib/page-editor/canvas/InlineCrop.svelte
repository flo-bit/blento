<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { Button, Icon, IconButton, Modal } from '@atmo-dev/kit';
	import { Check, Crop, Undo2 } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { everyId, tasksOf } from '@atmo-dev/kit/page-editor/core';
	import {
		centered,
		frameStyle,
		isCentered,
		maxZoom,
		panFrame,
		readFrame,
		withFrame,
		type ImageFrame
	} from '#lib/page/image-frame.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { cropZoom } from './crop-zoom.ts';
	import ImageAction from './ImageAction.svelte';

	const positions = {
		card: 'bottom-3 left-3',
		background: 'top-3 right-3',
		preview: 'top-1 right-1',
		portrait: '-bottom-2 -right-2 z-10',
		avatar: '-top-2 -left-2 z-10',
		logo: 'bottom-[3px] right-[5px] z-10',
		feature: 'top-3 right-3 z-10',
		tile: 'top-[5px] right-[5px] z-10'
	};
	let {
		ed,
		node,
		placement = 'card',
		phone,
		layer,
		decorative = false,
		actions
	}: {
		ed: EditorState;
		node: PageNode;
		placement?: keyof typeof positions;
		decorative?: boolean;
		// Only Story offers a phone override. All other crops stay on the leaf.
		phone?: {
			frame?: ImageFrame;
			change: (frame?: ImageFrame, shared?: ImageFrame, key?: string) => void;
		};
		// Studio owns its selection and puts the trigger in its layer toolbar.
		layer?: { angle: number; image: () => HTMLImageElement | null; finish: () => void };
		// Replace, Delete and Settings share one cluster with the crop toggle on every photo.
		actions?: Snippet;
	} = $props();
	let cluster = $state<HTMLDivElement>();
	let selected = $derived(ed.selected === node.id);
	const direct = $derived(
		!layer &&
			placement !== 'avatar' &&
			(placement !== 'feature' || !!actions) &&
			!node.generatedChildren &&
			!ed.cardFeed(node) &&
			(ed.typeOf(node)?.cardType === 'image' || ed.typeOf(node)?.type === 'link')
	);
	// Gallery tiles use the same Edit image menu and in-frame Done button as cards.
	const card = $derived(direct && (placement === 'card' || placement === 'tile'));
	let active = $state(false);
	let imageAnchor = $state<HTMLButtonElement>();
	let trigger = $state<HTMLButtonElement>();
	let viewport = $state<HTMLButtonElement>();
	// Use the edge opposite the toggle so the middle stays free for panning.
	const top = $derived(!layer && ['card', 'avatar', 'logo', 'portrait'].includes(placement));
	let shared = $derived(readFrame(node.style));
	let saved = $derived(phone?.frame ?? shared);
	let expanded = $state(false);
	let separate = $state(false);
	let sharedDraft = $state<ImageFrame>();
	let aspect = $state(1);
	let radius = $state('');
	let preview = $state<HTMLImageElement>();
	let controlsWidth = $state(0);
	// The modal fits the rotated rectangle, not its unrotated width and height.
	const angle = $derived(layer?.angle ?? 0);
	const sin = $derived(Math.abs(Math.sin((angle * Math.PI) / 180)));
	const cos = $derived(Math.abs(Math.cos((angle * Math.PI) / 180)));
	const boundsWidth = $derived(aspect * cos + sin);
	const boundsHeight = $derived(aspect * sin + cos);
	let draft = $state<ImageFrame>();
	let frame = $derived(draft ?? saved);
	let image = $state<HTMLImageElement>();
	let dragging = $state(false);

	function finish() {
		if (layer) return layer.finish();
		active = false;
		void tick().then(() => (card ? imageAnchor : trigger)?.focus({ preventScroll: true }));
	}

	$effect(() => {
		if (!selected || ed.settingsOpen) active = false;
	});

	$effect(() => {
		if (!active && !layer) return;
		const target = card ? imageAnchor : trigger;
		// Scope to the actual frame, not the whole card (which can also contain
		// an icon). Story controls are siblings of the photo, above the copy.
		const source = untrack(() =>
			layer
				? (layer.image() ?? undefined)
				: ((cluster ?? target)?.parentElement?.querySelector<HTMLImageElement>(
						'img.object-cover'
					) ?? undefined)
		);
		if (!source) return;
		image = source;
		return () => {
			expanded = false;
			image = undefined;
			sharedDraft = undefined;
			draft = undefined;
			dragging = false;
			pointers.clear();
		};
	});

	$effect(() => {
		const source = image;
		const scale = ed.zoom;
		if (!source || expanded) return;
		const measure = () => {
			// Ignore the image's own zoom and rotation. Account for the editor
			// scaling down a desktop canvas on a smaller device, though.
			const style = getComputedStyle(source);
			const w = parseFloat(style.width),
				h = parseFloat(style.height);
			// Leave 120px for the slider group, 40px for panning between the
			// controls and, in Story, room for the phone toggle next to Done.
			if (w && h && (w * scale < (phone ? 180 : 144) || h * scale < 132)) {
				aspect = w / h;
				const mask = source.closest('.profile-avatar, .portrait');
				radius = mask ? getComputedStyle(mask).borderRadius : '';
				separate = !!phone?.frame;
				expanded = true;
			}
		};
		untrack(measure);
		const observer = new ResizeObserver(measure);
		observer.observe(source);
		return () => observer.disconnect();
	});

	$effect(() => viewport?.focus({ preventScroll: true }));

	// Preview only the in-flight gesture on the actual image. The published
	// renderer owns its normal style; commit just once for a single Undo step.
	$effect(() => {
		const img = expanded ? preview : image;
		if (!img || (!expanded && !draft)) return;
		const crop = frameStyle(frame);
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

	const differs = (a: ImageFrame, b: ImageFrame) => a.zoom !== b.zoom || a.x !== b.x || a.y !== b.y;
	// A run of key presses is one Undo step, like typing. Pointer gestures stay separate.
	function commit(next: ImageFrame, key?: string) {
		if (!key) return ed.setImageFrame(node, next);
		const tx = ed.core.transaction({ key: `crop:${ed.open}:${node.id}:${key}` });
		const result = tx.run('replaceNode', {
			page: ed.open,
			node: withFrame(node, next),
			tasks: tasksOf(ed.doc, ed.page, everyId([node]))
		});
		tx.commit();
		if ('error' in result) ed.say(result.error.message);
	}
	function apply(next = frame, done = false, key?: string) {
		// Larger canvas: keep the entire session local until Done, including Reset.
		if (expanded && !done) {
			draft = next;
			return;
		}
		if (!expanded) draft = undefined;
		if (expanded && phone && (separate || phone.frame)) {
			const base = separate ? sharedDraft : next;
			const changeShared = base && differs(base, shared) ? base : undefined;
			if (changeShared || separate !== !!phone.frame || differs(next, saved)) {
				phone.change(separate ? next : undefined, changeShared);
			}
		} else if (differs(next, saved)) {
			if (phone?.frame) phone.change(next, undefined, key);
			else commit(next, key);
		}
		if (done) finish();
	}
	const surface = $derived(expanded ? preview : image);
	const scale = $derived(expanded ? 1 : ed.zoom);
	const zoom = (value: number) => Math.min(maxZoom, Math.max(100, Math.round(value)));
	function move(from: ImageFrame, dx: number, dy: number) {
		if (!viewport || !surface?.naturalHeight) return from;
		// Use the original dimensions, not the zoomed or rotated bounding box.
		const delta = local(dx, dy);
		return panFrame(
			from,
			surface.naturalWidth / surface.naturalHeight,
			surface.clientWidth * scale,
			surface.clientHeight * scale,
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
	let before: ImageFrame | undefined;
	function down(event: PointerEvent) {
		event.stopPropagation();
		if (!viewport || event.button !== 0 || pointers.size >= 2) return;
		if (!pointers.size) before = draft;
		viewport.setPointerCapture(event.pointerId);
		pointers.set(event.pointerId, event);
		start = gesture();
		dragging = true;
	}
	// Keep the same point under the cursor or the midpoint of a touch pinch.
	function zoomAt(from: ImageFrame, factor: number, x: number, y: number, dx = 0, dy = 0) {
		if (!viewport || !surface) return from;
		const nextZoom = zoom(from.zoom * factor);
		const growth = nextZoom / from.zoom - 1;
		const box = viewport.getBoundingClientRect();
		const origin = local(
			(from.x / 1000 - 0.5) * surface.clientWidth * scale,
			(from.y / 1000 - 0.5) * surface.clientHeight * scale,
			true
		);
		return move(
			{ ...from, zoom: nextZoom },
			dx - growth * (x - box.left - box.width / 2 - origin.x),
			dy - growth * (y - box.top - box.height / 2 - origin.y)
		);
	}
	function trackpad(x: number, y: number) {
		if (!viewport || pointers.size) return;
		const box = viewport.getBoundingClientRect();
		if (!(x >= box.left && x <= box.right && y >= box.top && y <= box.bottom)) {
			x = box.left + box.width / 2;
			y = box.top + box.height / 2;
		}
		const from = frame;
		return {
			update(factor: number) {
				// Reverse immediately at the limits, without first unwinding overscroll.
				const bounded = Math.min(maxZoom / from.zoom, Math.max(100 / from.zoom, factor));
				draft = zoomAt(from, bounded, x, y);
				return bounded;
			},
			end: () => apply()
		};
	}
	function drag(event: PointerEvent) {
		if (!viewport || !pointers.has(event.pointerId)) return;
		pointers.set(event.pointerId, event);
		const point = gesture();
		const dx = point.x - start.x,
			dy = point.y - start.y;
		draft = start.distance
			? zoomAt(start.frame, point.distance / start.distance, start.x, start.y, dx, dy)
			: move(start.frame, dx, dy);
	}
	function end(event: PointerEvent) {
		if (!pointers.delete(event.pointerId)) return;
		if (pointers.size) start = gesture();
		else {
			dragging = false;
			apply();
		}
	}
	// The system took the touch away. Never keep half a pan nobody finished.
	function interrupt(event: PointerEvent) {
		if (!pointers.has(event.pointerId)) return;
		pointers.clear();
		dragging = false;
		draft = before;
	}
	let typed = false;
	function key(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			finish();
			return;
		}
		// The editor leaves input shortcuts to native text fields, but a range has no history.
		if (
			(expanded || event.target instanceof HTMLInputElement) &&
			(event.ctrlKey || event.metaKey) &&
			['z', 'y'].includes(event.key.toLowerCase())
		) {
			event.preventDefault();
			event.stopPropagation();
			if (expanded) return;
			if (event.shiftKey || event.key.toLowerCase() === 'y') ed.redo();
			else ed.undo();
			return;
		}
		if (event.target !== viewport || event.metaKey || event.ctrlKey || event.altKey) return;
		const step = event.shiftKey ? 20 : 5;
		switch (event.key) {
			case 'ArrowLeft':
				apply(move(frame, -step, 0), false, 'pan');
				break;
			case 'ArrowRight':
				apply(move(frame, step, 0), false, 'pan');
				break;
			case 'ArrowUp':
				apply(move(frame, 0, -step), false, 'pan');
				break;
			case 'ArrowDown':
				apply(move(frame, 0, step), false, 'pan');
				break;
			case '+':
			case '=':
				apply({ ...frame, zoom: zoom(frame.zoom + 10) }, false, 'zoom');
				break;
			case '-':
				apply({ ...frame, zoom: zoom(frame.zoom - 10) }, false, 'zoom');
				break;
			default:
				return;
		}
		event.preventDefault();
		event.stopPropagation();
	}
</script>

{#snippet pan()}
	<button
		data-autofocus
		bind:this={viewport}
		use:cropZoom={trackpad}
		type="button"
		aria-label="Reposition image"
		title="Drag to reposition. Pinch or scroll to zoom."
		class="reposition pointer-events-auto absolute inset-0 z-20 size-full cursor-grab touch-none rounded-[inherit] outline-offset-[-2px] select-none focus-visible:outline-2 focus-visible:outline-white active:cursor-grabbing"
		onpointerdown={down}
		onpointermove={drag}
		onpointercancel={interrupt}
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
{/snippet}
{#snippet phoneToggle()}
	{#if phone}
		{@const only = expanded ? separate : !!phone.frame}
		<button
			type="button"
			aria-label="Phone only"
			aria-pressed={only}
			title={only ? 'Use shared crop' : 'Crop for phone only'}
			class={[
				'flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-black/70 px-3 text-xs font-medium text-white shadow-sm aria-pressed:bg-white aria-pressed:text-black',
				!expanded && 'absolute top-3 left-3 z-30'
			]}
			class:invisible={dragging}
			onkeydown={key}
			onpointerdown={(event) => event.stopPropagation()}
			onclick={(event) => {
				event.stopPropagation();
				if (expanded) {
					if (separate) draft = sharedDraft ?? shared;
					else sharedDraft = frame;
					separate = !separate;
				} else phone?.change(phone.frame ? undefined : saved);
			}}
		>
			<span
				aria-hidden="true"
				class="grid size-3.5 place-items-center rounded border border-current"
			>
				{#if only}<Icon img={Check} size={12} />{/if}
			</span>Phone only
		</button>
	{/if}
{/snippet}
{#snippet zoomBar()}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="zoom pointer-events-auto absolute left-1/2 z-30 flex -translate-x-1/2 items-center rounded-full bg-black/65 pl-3 text-white shadow-sm backdrop-blur-md"
		bind:clientWidth={controlsWidth}
		class:top={!expanded && top}
		class:with-done={card && !expanded}
		class:expanded
		class:dragging={!expanded && dragging}
		class:upright={!expanded && Math.abs(angle) > 90}
		onkeydown={key}
		onpointerdown={(event) => event.stopPropagation()}
		onclick={(event) => event.stopPropagation()}
	>
		<label class="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium tabular-nums">
			{#if controlsWidth >= (card && !expanded ? 192 : 152)}<span
					class="w-9 text-right"
					aria-hidden="true"
				>
					{frame.zoom}%
				</span>{/if}
			<input
				aria-label="Zoom"
				type="range"
				min="100"
				max={maxZoom}
				step="1"
				value={frame.zoom}
				aria-valuetext="{frame.zoom}%"
				class="h-8 min-w-0 flex-1 cursor-pointer accent-white"
				style:--progress={`${((frame.zoom - 100) / (maxZoom - 100)) * 100}%`}
				onkeydown={() => (typed = true)}
				onpointerdown={() => (typed = false)}
				oninput={(event) => (draft = { ...frame, zoom: zoom(event.currentTarget.valueAsNumber) })}
				onchange={() => apply(frame, false, typed ? 'zoom' : undefined)}
			/>
		</label>
		<IconButton
			size="sm"
			label="Reset"
			class="size-8! text-white! hover:bg-white/15!"
			disabled={isCentered(frame)}
			onclick={() => apply({ ...frame, ...centered })}
		>
			<Icon img={Undo2} size={16} />
		</IconButton>
		{#if card && !expanded}
			<IconButton
				size="sm"
				label="Done"
				class="hover:bg-base-200! size-8! shrink-0 rounded-full! bg-white! text-black!"
				onclick={() => apply(frame, true)}
			>
				<Icon img={Check} size={16} />
			</IconButton>
		{/if}
	</div>
{/snippet}

{#if expanded && image}
	{@const source = image}
	{#if layer}<span class="layer-dialog" hidden></span>{/if}
	<Modal
		title="Crop image"
		bind:open={
			() => expanded,
			(open) => {
				if (!open) finish();
			}
		}
		onkeydown={key}
		class={boundsWidth > 1.75 * boundsHeight ? 'max-w-4xl p-4 sm:p-5' : 'p-4 sm:p-5'}
	>
		<div class="stage flex min-h-24 items-center justify-center overflow-clip">
			<div
				class="relative"
				style:aspect-ratio={`${boundsWidth} / ${boundsHeight}`}
				style:width={`min(100%, max(6rem, 100dvh - ${phone ? 16 : 13}rem) * ${boundsWidth / boundsHeight})`}
			>
				<div
					class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
					style:border-radius={radius}
					style:rotate={`${angle}deg`}
					style:width={`${(aspect / boundsWidth) * 100}%`}
					style:height={`${100 / boundsHeight}%`}
				>
					<div class="bg-base-200 dark:bg-base-800 size-full overflow-hidden rounded-[inherit]">
						<img
							bind:this={preview}
							src={source.currentSrc || source.src}
							alt=""
							class={[
								'size-full',
								source.matches('.slide img[data-photo]') ||
								(placement === 'logo' && shared.ratio === 'original')
									? 'object-contain'
									: 'object-cover'
							]}
						/>
					</div>
					{@render pan()}
				</div>
			</div>
		</div>
		<div class="mt-4 flex flex-wrap items-center justify-between gap-3">
			{@render zoomBar()}
			{@render phoneToggle()}
			<Button class="ml-auto" onclick={() => apply(frame, true)}>Done</Button>
		</div>
	</Modal>
{:else if (active || layer) && image}
	{@render pan()}
	{@render phoneToggle()}
	{@render zoomBar()}
{/if}
{#snippet toggle()}
	{@const hover = !['feature', 'portrait', 'avatar'].includes(placement) && !selected}
	<button
		bind:this={trigger}
		type="button"
		aria-label={active && !expanded ? 'Done' : 'Crop image'}
		title={active && !expanded ? 'Done' : 'Crop image'}
		aria-pressed={active}
		class={[
			'card-action crop-toggle',
			!actions && 'absolute',
			!actions && positions[placement],
			active && 'bg-accent-500! text-accent-950! z-40!',
			!actions && hover && 'on-hover'
		]}
		onkeydown={(event) => {
			if (active) key(event);
		}}
		onclick={(event) => {
			event.stopPropagation();
			if (active) return finish();
			ed.select(node.id);
			active = true;
		}}
	>
		<Icon img={active ? Check : Crop} size={16} />
	</button>
{/snippet}
{#if direct && (card || !active)}
	<ImageAction
		{ed}
		{node}
		{card}
		{active}
		bind:anchor={imageAnchor}
		{decorative}
		externalDrop={placement === 'feature' || placement === 'tile'}
		crop={() => (active = true)}
	/>
{/if}
{#if !layer && actions}
	<div
		bind:this={cluster}
		class={[
			'photo-actions absolute flex items-center gap-1.5',
			direct && !selected && 'quiet',
			positions[placement],
			active && 'z-40!',
			!['feature', 'portrait', 'avatar'].includes(placement) && !selected && 'on-hover'
		]}
	>
		<!-- Keep the toggle where it was: Done replaces Crop in place. -->
		<span class={['contents', active && '[&>*]:invisible']}>{@render actions()}</span>
		{@render toggle()}
	</div>
{:else if !layer && !card}
	{@render toggle()}
{/if}

<style>
	.photo-actions.quiet:not(:focus-within, :hover) {
		opacity: 0 !important;
	}
	@media (hover: none) {
		.photo-actions.quiet:not(:focus-within) {
			pointer-events: none !important;
		}
	}
	/* Extreme banners and tall strips still have a two-finger touch target.
	   Keep the frame and thus the pan and pinch geometry unchanged. */
	.stage .reposition::after {
		content: '';
		position: absolute;
		top: 50%;
		left: 50%;
		translate: -50% -50%;
		width: max(100%, 6rem);
		height: max(100%, 6rem);
	}
	.zoom.with-done {
		width: min(15.5rem, calc(100% - 1rem));
	}
	/* Studio's normal Done lives beside the layer instead of on it. */
	:global(.handles):has(.layer-dialog) ~ :global([data-action='crop']),
	:global([data-node]):has(.reposition)
		:global(
			:is(
				.card-action:not(.crop-toggle),
				.card-label,
				[data-remove],
				[data-settings-button],
				[data-handle]
			)
		) {
		display: none;
	}
	.zoom {
		width: min(13rem, calc(100% - 1.5rem));
		bottom: 12px;
		padding-block: 2px;
		padding-right: 2px;
		gap: 4px;
		touch-action: none;
	}
	.zoom.top {
		top: 12px;
		bottom: auto;
	}
	.zoom.expanded {
		position: static;
		translate: none;
		flex: 1 1 10rem;
		min-width: 0;
	}
	.zoom.upright {
		rotate: 180deg;
	}
	.zoom.dragging {
		opacity: 0;
		pointer-events: none;
	}
	.zoom input {
		appearance: none;
		background: linear-gradient(to right, white var(--progress), #ffffff55 var(--progress)) center /
			100% 3px no-repeat;
	}
	.zoom input::-webkit-slider-thumb {
		appearance: none;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: white;
	}
	.zoom input::-moz-range-thumb {
		width: 14px;
		height: 14px;
		border: 0;
		border-radius: 50%;
		background: white;
	}
</style>
