<script lang="ts">
	// A Canvas section in the editor: the shared Canvas surface over the page's own history. Cards
	// are the site's card views; Add, card settings, Undo and Publish are the editor's own. Select
	// moves, resizes and turns; a double click (or Enter) lets a card's own controls take input
	// until Done. The opening view is what visitors see first.
	import { onDestroy, untrack } from 'svelte';
	import { Button, Icon, Menu, MenuItem, MenuSeparator } from '@atmo-dev/kit';
	import {
		ArrowUpRight,
		BringToFront,
		Check,
		Circle,
		Copy,
		Ellipsis,
		Locate,
		Minus,
		MousePointer2,
		Pencil,
		Pin,
		Plus,
		Settings2,
		SlidersHorizontal,
		SendToBack,
		Square,
		Trash2,
		Type
	} from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { CanvasSurface } from '@atmo-dev/canvas';
	import {
		createEditor,
		toWorld,
		type CanvasEditor,
		type EditorSnapshot,
		zoomAt,
		type HostObject,
		type Tool,
		type Viewport
	} from '@atmo-dev/canvas/data';
	import type { HostResolver } from '@atmo-dev/canvas/renderer';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import type { Leaf as LeafView } from '#lib/page/types.ts';
	import {
		cardLabel,
		homeRect,
		homeView,
		idOf,
		INK,
		visibleRect,
		type Surface
	} from '#lib/page/canvas.ts';
	import { SectionHistory } from '../canvas-history.ts';
	import type { Cell } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { controlsFor } from './controls.ts';
	import Leaf from './Leaf.svelte';

	let {
		ed,
		section,
		leaves,
		touch
	}: {
		ed: EditorState;
		section: PageNode;
		leaves: Map<string, LeafView | null>;
		touch: boolean;
		onslot: (section: PageNode, cell: Cell, quick?: 'text' | 'image') => void;
		onkey: (event: KeyboardEvent, node: PageNode) => boolean;
	} = $props();

	const history = untrack(() => new SectionHistory(ed, section.id));
	let canvas = $state.raw(history.state);
	const PAD = 16;
	let width = $state(0);
	let height = $state(0);
	// Made once the frame is measured, so it opens on the published page's view (`homeView`).
	let editor = $state.raw<CanvasEditor>();
	let snap = $state.raw<EditorSnapshot>();
	let fitted: Viewport;
	let offEditor = () => {};
	const offHistory = history.subscribe(() => (canvas = history.state));
	$effect(() => {
		if (!width || !height || editor) return;
		untrack(() => {
			fitted = homeView(homeRect(canvas), width, height, PAD);
			const made = createEditor({
				history,
				initialViewport: fitted,
				tools: ['select', 'pan', 'draw', 'text', 'rectangle', 'ellipse', 'arrow'],
				defaults: {
					textColor: INK,
					textSize: 32,
					shapeFill: 'none',
					shapeStroke: INK,
					strokeWidth: 3
				},
				onerror: (error) => ed.say(error.message)
			});
			made.setInk(INK, 6);
			// A finger draws and places shapes like a mouse; in Select it moves cards.
			made.setTouchDraw(true);
			snap = made.snapshot;
			offEditor = made.subscribe(() => (snap = made.snapshot));
			editor = made;
		});
	});
	onDestroy(() => {
		offEditor();
		offHistory();
		editor?.destroy();
		history.destroy();
	});

	// Refit on rotation or sidebar resize. If the user navigated away from home,
	// preserve their zoom and the world point under the center instead.
	let previousSize: { width: number; height: number } | undefined;
	$effect(() => {
		if (!editor || !width || !height) return;
		const view = editor.snapshot.viewport;
		if (previousSize && view.x === fitted.x && view.y === fitted.y && view.scale === fitted.scale) {
			untrack(goHome);
		} else if (previousSize) {
			editor.setViewport({
				...view,
				x: view.x + (width - previousSize.width) / 2,
				y: view.y + (height - previousSize.height) / 2
			});
		}
		previousSize = { width, height };
	});

	// New cards go to the middle of what the editor shows.
	$effect(() => {
		const view = snap?.viewport;
		if (view && width && height)
			ed.canvasCenter.set(section.id, {
				...toWorld({ x: width / 2, y: height / 2 }, view),
				scale: view.scale
			});
		const id = section.id;
		return () => {
			ed.canvasCenter.delete(id);
		};
	});

	// One placement per card: the card's view, inert until it is entered.
	const resolveHost: HostResolver = (ref) => (leaves.has(idOf(ref)) ? card : undefined);
	const hostLabel = (placement: HostObject) => {
		const leaf = leaves.get(idOf(placement.ref));
		return leaf ? cardLabel(leaf.item) : 'Missing card';
	};
	const nodeOf = (ref: string) => section.children?.find((child) => child.id === idOf(ref));

	// The page's selection follows the canvas's, so card settings and Delete work as elsewhere.
	const selectedCard = $derived.by(() => {
		if (!snap || snap.selected.length !== 1) return undefined;
		const object = snap.objects.find((o) => o.id === snap!.selected[0]);
		return object?.kind === 'host' ? nodeOf(object.ref) : undefined;
	});
	$effect(() => {
		const id = selectedCard?.id ?? null;
		untrack(() => {
			if (id && ed.selected !== id) ed.select(id);
			else if (!id && ed.selected && section.children?.some((c) => c.id === ed.selected))
				ed.select(null);
			if (snap?.selected.length && ed.currentId !== section.id) ed.currentId = section.id;
		});
	});
	// Selected from outside (a newly added card): select its placement.
	$effect(() => {
		const id = ed.selected;
		untrack(() => {
			if (id === selectedCard?.id || !snap || !editor) return;
			const object = snap.objects.find((o) => o.kind === 'host' && idOf(o.ref) === id);
			if (object) editor.select([object.id]);
			else if (selectedCard) editor.select([]);
		});
	});

	const tools: { tool: Tool; label: string; icon: typeof Pencil }[] = [
		{ tool: 'select', label: 'Select', icon: MousePointer2 },
		{ tool: 'draw', label: 'Draw', icon: Pencil },
		{ tool: 'text', label: 'Text', icon: Type }
	];
	const shapes: { tool: Tool; label: string; icon: typeof Pencil }[] = [
		{ tool: 'rectangle', label: 'Rectangle', icon: Square },
		{ tool: 'ellipse', label: 'Ellipse', icon: Circle },
		{ tool: 'arrow', label: 'Arrow', icon: ArrowUpRight }
	];
	const zoomBy = (factor: number) =>
		snap &&
		editor?.setViewport(
			zoomAt(
				snap.viewport,
				{ x: width / 2, y: height / 2 },
				Math.min(3, Math.max(0.1, snap.viewport.scale * factor))
			)
		);
	function goHome() {
		fitted = homeView(homeRect(canvas), width, height, PAD);
		editor?.setViewport(fitted);
	}
	function setStart() {
		if (!snap) return;
		history.setOptions({ ...canvas.options, home: visibleRect(snap.viewport, width, height, PAD) });
		ed.say('Visitors start here');
	}
	function setSurface(kind: Surface['kind']) {
		const surface: Surface =
			kind === 'fixed' ? { kind, width: 1200, height: 800 } : { kind: 'infinite' };
		history.setOptions({ ...canvas.options, surface });
	}
	function layer(direction: number) {
		editor?.layer(direction);
	}
	const scrollable = $derived(snap?.tool === 'select' && !snap.interacting);
	const paper = (target: EventTarget | null) =>
		scrollable &&
		target instanceof Element &&
		!target.closest('[data-element], [data-handle], [data-handle-hit], [data-canvas-control]');

	// The free canvas consumes every touchstart. Reserve one finger on blank Select
	// paper for native page scroll. If another joins, the surface never saw the
	// first contact, so navigate from the pair here rather than forwarding half a gesture.
	function paperGestures(frame: HTMLElement) {
		let start: Touch | undefined;
		let tap = false;
		let pinch: { view: Viewport; anchor: ReturnType<typeof grip> } | undefined;
		function grip([a, b]: TouchList) {
			const rect = frame.getBoundingClientRect();
			return {
				x: (((a.clientX + b.clientX) / 2 - rect.left) * width) / rect.width,
				y: (((a.clientY + b.clientY) / 2 - rect.top) * height) / rect.height,
				spread: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY))
			};
		}
		function touch(event: TouchEvent) {
			const { type, touches, changedTouches } = event;
			if (type === 'touchstart' && touches.length === changedTouches.length) {
				const first = touches[0];
				start =
					touches.length === 1 &&
					paper(first.target) &&
					!('touchType' in first && first.touchType === 'stylus')
						? first
						: undefined;
				tap = true;
				pinch = undefined;
			}
			if (!start) return;
			event.stopPropagation();
			if (touches.length >= 2 && editor) {
				tap = false;
				// A second contact outside the frame belongs to the browser. Only
				// take over if we also received its touchstart here.
				if (!pinch && type !== 'touchstart') return;
				if (event.cancelable) event.preventDefault();
				const now = grip(touches);
				if (!pinch || type !== 'touchmove') pinch = { view: editor.snapshot.viewport, anchor: now };
				else {
					const { view, anchor } = pinch;
					editor.setViewport(zoomAt(view, anchor, (view.scale * now.spread) / anchor.spread, now));
				}
				return;
			}
			const point = changedTouches[0];
			if (Math.hypot(point.clientX - start.clientX, point.clientY - start.clientY) > 8) tap = false;
			if (!touches.length) {
				if (tap && type === 'touchend') editor?.select([]);
				start = undefined;
				pinch = undefined;
			}
		}
		const controller = new AbortController();
		// Safari also emits gesture events for the same fingers. Keep the surface's
		// trackpad handler from applying the pinch a second time.
		frame.addEventListener(
			'gesturestart',
			(event) => {
				if (start) event.stopPropagation();
			},
			{ capture: true, signal: controller.signal }
		);
		for (const name of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const)
			frame.addEventListener(name, touch, {
				capture: true,
				passive: false,
				signal: controller.signal
			});
		return () => controller.abort();
	}
	function paperWheel(event: WheelEvent) {
		if (
			paper(event.target) &&
			!event.ctrlKey &&
			!event.metaKey &&
			!event.shiftKey &&
			Math.abs(event.deltaY) > Math.abs(event.deltaX) &&
			document.documentElement.scrollHeight > innerHeight + 1
		)
			event.stopPropagation();
	}

	/** Keys inside a card being used are the card's; the page's shortcuts wait. */
	function keydown(event: KeyboardEvent) {
		if (snap?.interacting || snap?.editing) event.stopPropagation();
		const mod = event.metaKey || event.ctrlKey;
		// Canvas owns undo, Delete and copies of its own objects; the page owns them for cards.
		if (mod && ['z', 'y', 'd'].includes(event.key.toLowerCase())) event.stopPropagation();
	}
</script>

{#snippet card(placement: HostObject)}
	{@const node = nodeOf(placement.ref)}
	{@const leaf = node ? (leaves.get(node.id) ?? null) : null}
	{#if node}
		<div
			class="size-full"
			data-node={node.id}
			aria-pressed={snap?.interacting === placement.id}
			style:container-name="card"
			style:container-type="size"
		>
			{#if leaf}
				<BaseCard
					item={{ ...leaf.item, cardData: { ...leaf.item.cardData, label: undefined } }}
					style={leaf.style}
				>
					<Leaf {ed} {node} {leaf} section={{ kind: 'canvas' }} />
				</BaseCard>
			{:else}
				<Leaf {ed} {node} {leaf} section={{ kind: 'canvas' }} />
			{/if}
		</div>
	{/if}
{/snippet}

<!-- Keep the section controls and sticky drawing tools in separate editor rows. -->
<div class="grid gap-2" class:pt-11={!ed.contentOnly} data-canvas-editor>
	{#if editor && snap}
		{@const shape = shapes.find((entry) => entry.tool === snap!.tool)}
		<div
			class="canvas-tools bg-base-50/90 dark:bg-base-900/90 border-base-200 dark:border-base-800 sticky z-20 flex items-center gap-1 rounded-2xl border p-1 backdrop-blur"
			role="toolbar"
			aria-label="Canvas tools"
		>
			{#each tools as entry (entry.tool)}
				<Button
					variant={snap.tool === entry.tool ? 'secondary' : 'ghost'}
					size="icon"
					aria-label={entry.label}
					aria-pressed={snap.tool === entry.tool}
					onclick={() => editor?.setTool(entry.tool)}
				>
					<Icon img={entry.icon} size={17} />
				</Button>
			{/each}
			<Menu label="Shapes">
				{#snippet trigger({ props })}
					<Button
						{...props}
						variant={shape ? 'secondary' : 'ghost'}
						size="icon"
						aria-label="Shapes"
					>
						<Icon img={shape?.icon ?? Square} size={17} />
					</Button>
				{/snippet}
				{#each shapes as entry (entry.tool)}
					<MenuItem icon={entry.icon} onselect={() => editor?.setTool(entry.tool)}>
						{entry.label}
					</MenuItem>
				{/each}
			</Menu>
			{#if snap.selected.length}
				<Menu label="Selection">
					{#snippet trigger({ props })}
						<Button {...props} variant="ghost" size="icon" aria-label="More">
							<Icon img={Ellipsis} size={17} />
						</Button>
					{/snippet}
					{#if selectedCard && (ed.cardFeed(selectedCard) || controlsFor(ed.typeOf(selectedCard), true, touch).settings)}
						<MenuItem
							icon={Settings2}
							onselect={() => selectedCard && ed.select(selectedCard.id, true)}
						>
							Settings
						</MenuItem>
					{/if}
					<MenuItem icon={BringToFront} onselect={() => layer(1)}>Bring forward</MenuItem>
					<MenuItem icon={SendToBack} onselect={() => layer(-1)}>Send backward</MenuItem>
					<MenuItem icon={Copy} onselect={() => editor?.duplicate()}>Duplicate</MenuItem>
					<MenuSeparator />
					<MenuItem icon={Trash2} destructive onselect={() => editor?.remove()}>Delete</MenuItem>
				</Menu>
			{/if}
			<div class="ml-auto flex items-center gap-1">
				{#if snap.interacting}
					<Button size="sm" onclick={() => editor?.escape()}>
						<Icon img={Check} size={15} />Done
					</Button>
				{:else}
					<Button variant="ghost" size="icon" aria-label="Back to the start" onclick={goHome}>
						<Icon img={Locate} size={17} />
					</Button>
					<Menu label="View">
						{#snippet trigger({ props })}
							<Button {...props} variant="ghost" size="icon" aria-label="View">
								<Icon img={SlidersHorizontal} size={17} />
							</Button>
						{/snippet}
						<MenuItem icon={Plus} onselect={() => zoomBy(1.25)}>Zoom in</MenuItem>
						<MenuItem icon={Minus} onselect={() => zoomBy(0.8)}>Zoom out</MenuItem>
						<MenuItem icon={Pin} onselect={setStart}>Visitors start here</MenuItem>
						<MenuSeparator />
						<MenuItem
							icon={canvas.options.surface.kind === 'infinite' ? Check : undefined}
							onselect={() => setSurface('infinite')}
						>
							Endless
						</MenuItem>
						<MenuItem
							icon={canvas.options.surface.kind === 'fixed' ? Check : undefined}
							onselect={() => setSurface('fixed')}
						>
							Page, 1200 × 800
						</MenuItem>
					</Menu>
				{/if}
			</div>
		</div>
	{:else}
		<div class="h-12"></div>
	{/if}
	<!-- svelte-ignore a11y_no_static_element_interactions (keys are only stopped from reaching the page) -->
	<div
		class={[
			'canvas-frame rounded-card relative overflow-hidden',
			canvas.options.surface.kind === 'fixed' && 'fixed-surface'
		]}
		class:scrollable
		{@attach paperGestures}
		onwheelcapture={paperWheel}
		bind:clientWidth={width}
		bind:clientHeight={height}
		onkeydown={keydown}
		onclick={(event) => {
			// The section must not clear the card selection the canvas just made.
			event.stopPropagation();
			ed.currentId = section.id;
		}}
	>
		{#if editor && snap}
			<CanvasSurface
				{editor}
				navigation="free"
				padding={PAD}
				panWithFinger={false}
				label="Canvas"
				textLabel="Text"
				{resolveHost}
				{hostLabel}
			/>
		{/if}
	</div>
</div>

<style>
	.canvas-tools {
		top: calc(var(--atmo-nav-top) + 0.5rem);
	}
	.canvas-tools :global(button) {
		min-width: 0;
		flex-shrink: 1;
	}
	.scrollable :global(.stage) {
		touch-action: pan-y pinch-zoom;
	}
	.scrollable :global(:is([data-element], [data-handle], [data-handle-hit])) {
		touch-action: none;
	}
	.canvas-frame {
		height: min(72svh, 44rem);
		background: color-mix(in srgb, currentColor 4%, var(--theme-page-bg, transparent));
		color: var(--theme-text);
	}
	/* Cards draw their own shadow: the placement must not clip it. */
	.canvas-frame :global(.placement > .content) {
		overflow: visible;
	}
	.canvas-frame :global(.canvas-surface) {
		height: 100%;
	}
	/* The site's text color for ink and words left in the default color. */
	.canvas-frame :global(path[fill='#18181b']) {
		fill: currentColor;
	}
	.canvas-frame :global(path[stroke='#18181b']) {
		stroke: currentColor;
	}
	.canvas-frame :global(.canvas-text:is([style*='#18181b'], [style*='rgb(24, 24, 27)'])) {
		color: currentColor !important;
	}
	.fixed-surface :global([data-artboard]) {
		fill: var(--theme-card-bg, var(--theme-page-bg, #fff));
	}
</style>
