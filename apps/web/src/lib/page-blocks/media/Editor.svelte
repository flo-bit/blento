<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Icon } from '@atmo-dev/kit';
	import { mediaClock } from './clock.svelte.ts';
	import {
		Images,
		Plus,
		Type,
		Link,
		GripVertical,
		Ellipsis,
		Trash2,
		X,
		Image
	} from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { EditorProps } from '../types.ts';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import Body from '#lib/atmo/view/Body.svelte';
	import Leaf from '#lib/page-editor/canvas/Leaf.svelte';
	import EditLine from '#lib/page-editor/canvas/EditLine.svelte';
	import CardActions from '#lib/page-editor/canvas/CardActions.svelte';
	import InlineCrop from '#lib/page-editor/canvas/InlineCrop.svelte';
	import { controlsFor } from '#lib/page-editor/canvas/controls.ts';
	import { photoDrop } from '#lib/page-editor/canvas/photo-drop.ts';
	import { getPageHost } from '#lib/page/context.ts';
	import { preferences } from './media.ts';
	import { mediaItems, mediaRatio, type MediaItem } from './items.ts';
	import { accepts, upload, validImage } from './upload.ts';
	import Layout from './Layout.svelte';
	import Adjust from '../adjust.svelte';
	import Picture from './Picture.svelte';
	import TickerItem from './TickerItem.svelte';
	import TickerUrl from './TickerUrl.svelte';
	let { ed, section, kind, options, leaves, onslot, onkey, touch }: EditorProps = $props();
	const host = getPageHost();
	let draft = $state<{
		columns?: number;
		gapPx?: number;
		stripHeight?: number;
		frameHeight?: number;
	}>({});
	let prefs = $derived(preferences({ ...options, ...draft }));
	function measureFrame(handle: HTMLElement) {
		const { width, height } = handle.closest('[data-media-id]')!.getBoundingClientRect();
		return (dy: number) => ((height + dy) * 100) / width;
	}
	function measureColumns(handle: HTMLElement) {
		const tile = handle.closest<HTMLElement>('[data-media-id]')!;
		const track = tile.parentElement!;
		const gap = parseFloat(getComputedStyle(track).columnGap);
		const width = track.getBoundingClientRect().width;
		const cell = tile.getBoundingClientRect().width;
		return (dx: number) => (width + gap) / Math.max(1, cell + gap + dx);
	}
	const manualGallery = $derived(kind === 'gallery');
	let nodes = $derived(section.children ?? []);
	let selected = $derived(nodes.findIndex((node) => node.id === ed.selected));
	let active = $derived(nodes[selected]);
	// Only ordinary photos have InlineCrop's card menu. Keep the action row
	// for other slides, without changing its height as selection moves.
	const imageSlide = (node: PageNode) =>
		kind === 'carousel' &&
		!!leaves.get(node.id) &&
		controlsFor(ed.typeOf(node), false).image &&
		!node.generatedChildren &&
		!ed.cardFeed(node);
	const needsTools = $derived(kind !== 'carousel' || nodes.some((node) => !imageSlide(node)));
	const clock = mediaClock(
		() =>
			(kind === 'carousel' || manualGallery) &&
			nodes.some((node) => {
				const body = leaves.get(node.id)?.body;
				return body?.kind === 'list' && !!body.events;
			})
	);
	const slides = $derived(
		nodes.flatMap((node, index) => {
			const leaf = leaves.get(node.id);
			const items: MediaItem[] = leaf
				? mediaItems(leaf, host, kind, clock())
				: [{ id: node.id, parent: node.id }];
			return items.map((item, offset) => ({
				...item,
				node,
				index,
				offset,
				group: item.group || (node.generatedChildren ? ed.nameOf(node) : undefined)
			}));
		})
	);
	let views = $state<Record<string, Leaf>>({});
	let lines = $state<Record<string, HTMLDivElement>>({});
	let wrapper: HTMLDivElement;
	let input: HTMLInputElement;
	let replacement: HTMLInputElement;
	let over = $state(false);
	let dragging = $state<string | null>(null);
	let target = $state<string | null>(null);
	let origin: { page: string; section: PageNode; replace?: string } | undefined;
	const cell = { x: 0, y: 0, width: 1, height: 1 };
	function choose(replace?: string) {
		origin = { page: ed.open, section, replace };
		const picker = replace ? replacement : input;
		picker.value = '';
		picker.click();
	}
	function receive(files: FileList | null, replace = false) {
		const started = origin;
		origin = undefined;
		if (!files?.length || (started && (started.page !== ed.open || started.section !== section)))
			return;
		if (replace) {
			const old = nodes.find((node) => node.id === started?.replace);
			if (old && validImage(files[0])) ed.addImageFile(files[0], old);
			else ed.say('Choose an image up to 10 MB.');
		} else upload(ed, section, Array.from(files));
	}
	function swap(node: PageNode, file: File) {
		if (validImage(file)) ed.addImageFile(file, node);
		else ed.say('Choose an image up to 10 MB.');
	}
	function drop(event: DragEvent) {
		over = false;
		if (!event.dataTransfer?.files.length) return;
		event.preventDefault();
		event.stopPropagation();
		upload(ed, section, Array.from(event.dataTransfer.files));
	}
	function reveal(id: string, focus = false) {
		const el = Array.from(wrapper.querySelectorAll<HTMLElement>('[data-node]')).find(
			(el) => el.dataset.node === id
		);
		if (focus) el?.focus({ preventScroll: true });
		el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	}
	$effect(() => {
		const id = active?.id;
		if (id) void tick().then(() => reveal(id));
	});
	function move(node: PageNode, by: number) {
		if (!by) return;
		const tiles = () => Array.from(wrapper.querySelectorAll<HTMLElement>('[data-media-id]'));
		const before = matchMedia('(prefers-reduced-motion: reduce)').matches
			? null
			: new Map(tiles().map((el) => [el.dataset.mediaId, el.getBoundingClientRect()]));
		ed.moveChild(node, by);
		ed.select(node.id);
		void tick().then(() => {
			if (!wrapper?.isConnected) return;
			reveal(node.id, true);
			if (!before) return;
			for (const el of tiles()) {
				const from = before.get(el.dataset.mediaId);
				if (!from) continue;
				const to = el.getBoundingClientRect();
				if (to.left !== from.left || to.top !== from.top)
					el.animate(
						[
							{
								translate: `${(from.left - to.left) / ed.zoom}px ${(from.top - to.top) / ed.zoom}px`
							},
							{ translate: '0px 0px' }
						],
						{ duration: 180, easing: 'ease-out' }
					);
			}
		});
	}
	function keys(event: KeyboardEvent, node: PageNode) {
		if (
			event.target !== event.currentTarget ||
			onkey(event, node) ||
			event.metaKey ||
			event.ctrlKey ||
			event.altKey
		)
			return;
		const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (by) {
			event.preventDefault();
			move(node, by);
		}
	}
	let scroller = 0;
	function drag(e: PointerEvent) {
		if (!dragging) return;
		// A slideshow or filmstrip shows few photos: scroll the rail near its edges.
		const rail = wrapper.querySelector<HTMLElement>('.rail');
		cancelAnimationFrame(scroller);
		if (rail) {
			const box = rail.getBoundingClientRect();
			const edge = Math.min(64, box.width / 5);
			const by = e.clientX < box.left + edge ? -1 : e.clientX > box.right - edge ? 1 : 0;
			if (by) {
				const step = () => {
					if (!dragging) return;
					rail.scrollBy({ left: by * 14 });
					scroller = requestAnimationFrame(step);
				};
				scroller = requestAnimationFrame(step);
			}
		}
		const hover = document
			.elementFromPoint(e.clientX, e.clientY)
			?.closest<HTMLElement>('[data-media-id]');
		target =
			hover && wrapper.contains(hover)
				? (slides.find((s) => s.id === hover.dataset.mediaId)?.parent ?? null)
				: null;
	}
	function finish(cancel = false) {
		cancelAnimationFrame(scroller);
		const from = nodes.findIndex((node) => node.id === dragging),
			to = nodes.findIndex((node) => node.id === target);
		dragging = target = null;
		if (!cancel && from >= 0 && to >= 0) move(nodes[from], to - from);
	}
	export function editText(id: string) {
		views[id]?.edit();
		lines[id]?.querySelector('button')?.click();
	}
</script>

<svelte:window
	onkeydown={(event) => {
		if (dragging && event.key === 'Escape') {
			event.preventDefault();
			finish(true);
		}
	}}
/>
<div
	class="editor"
	bind:this={wrapper}
	class:over
	role="group"
	aria-label={`${kind} editor`}
	ondrop={drop}
	ondragover={(e) => {
		if (e.dataTransfer?.types.includes('Files')) {
			e.preventDefault();
			e.stopPropagation();
			over = true;
		}
	}}
	ondragleave={(e) => {
		if (!(e.relatedTarget instanceof Node) || !wrapper.contains(e.relatedTarget)) over = false;
	}}
>
	<input
		hidden
		type="file"
		accept={accepts}
		multiple
		aria-label="Upload images"
		bind:this={input}
		onchange={(e) => receive(e.currentTarget.files)}
	/>
	<input
		hidden
		type="file"
		accept={accepts}
		aria-label="Replace chosen image"
		bind:this={replacement}
		onchange={(e) => receive(e.currentTarget.files, true)}
	/>
	{#snippet addSlide()}
		<button
			type="button"
			data-free
			aria-label={ed.contentOnly ? 'Add photos' : 'Add content'}
			class="border-base-400/80 text-base-600 hover:border-accent-600 hover:text-accent-700 hover:bg-accent-500/5 dark:border-base-600 dark:text-base-400 dark:hover:border-accent-400 dark:hover:text-accent-300 focus-visible:outline-accent-500 rounded-card absolute inset-0 grid cursor-pointer place-items-center border border-dashed"
			onclick={(event) => {
				event.stopPropagation();
				if (ed.contentOnly) choose();
				else onslot(section, { index: nodes.length });
			}}
		>
			<Icon img={Plus} size={26} />
		</button>
	{/snippet}
	{#if manualGallery}
		<!-- Before the photos so even a long album has an obvious way to append. -->
		<div class="gallery-add" class:empty={!nodes.length}>
			<Button
				data-free
				variant="secondary"
				class="min-h-11 scroll-mt-24 rounded-full"
				onclick={(event) => {
					event.stopPropagation();
					choose();
				}}
			>
				<Icon img={Plus} size={17} />Add photos
			</Button>
			{#if !ed.contentOnly}
				<Button
					data-free
					variant="ghost"
					onclick={(event) => {
						event.stopPropagation();
						onslot(section, cell);
					}}
				>
					Add content
				</Button>
			{/if}
		</div>
	{/if}
	{#if nodes.length || kind === 'carousel'}
		<Layout
			trailing={kind === 'carousel' ? addSlide : undefined}
			{kind}
			{prefs}
			ids={slides.map((s) => s.id)}
			ratios={slides.map(mediaRatio)}
			editing
		>
			{#snippet boundaries(columns, limit, gap, width)}
				{#if kind === 'gallery' && width}
					{#if prefs.layout === 'Filmstrip'}
						{@const max = Math.min(440, Math.floor(width * 0.78))}
						{@const height = Math.min(
							max,
							prefs.stripHeight ?? { Small: 138, Medium: 220, Large: 340 }[prefs.size]
						)}
						{#if max > 100}<div class="strip-boundary">
								<Adjust
									vertical
									label="Photo height"
									value={height}
									min={100}
									{max}
									unit="px"
									stops={[138, 220, 340]}
									measure={() => {
										const start = height;
										return (dy) => start + dy;
									}}
									preview={(v) => (draft = v === undefined ? {} : { stripHeight: v })}
									commit={(stripHeight) => ed.setBlock(section, { stripHeight })}
								/>
							</div>{/if}
					{:else}
						{#if prefs.layout === 'Grid'}
							<div class="frame-boundary">
								<Adjust
									vertical
									label="Frame height"
									value={prefs.frameHeight ??
										{ Square: 100, Portrait: 125, Landscape: 67 }[prefs.shape]}
									min={65}
									max={150}
									unit="%"
									stops={[67, 100, 125]}
									measure={measureFrame}
									preview={(v) => (draft = v === undefined ? {} : { frameHeight: v })}
									commit={(frameHeight) => ed.setBlock(section, { frameHeight })}
								/>
							</div>
						{/if}
						{#if prefs.layout !== 'Justified' && limit > 1}
							<div class="column-boundary" class:edge={columns === 1}>
								<Adjust
									label="Columns"
									value={columns}
									min={1}
									max={limit}
									unit=""
									stops={[]}
									reversed
									measure={measureColumns}
									preview={(v) => (draft = v === undefined ? {} : { columns: v })}
									commit={(columns) => ed.setBlock(section, { columns })}
								/>
							</div>
						{/if}
						{#if slides.length > 1}<div
								class="gap-boundary"
								class:corner={prefs.layout === 'Grid'}
								class:edge={columns === 1}
							>
								<Adjust
									vertical
									label="Spacing"
									value={gap}
									min={0}
									max={40}
									unit="px"
									snapDistance={2}
									stops={[0, 8, 16, 24]}
									measure={() => {
										const start = gap;
										return (dy) => start + dy;
									}}
									preview={(v) => (draft = v === undefined ? {} : { gapPx: v })}
									commit={(gapPx) => ed.setBlock(section, { gapPx })}
								/>
							</div>{/if}
					{/if}
				{/if}
			{/snippet}
			{#snippet children(i)}
				{@const { node, leaf, picture: item, index, group, offset, message } = slides[i]}
				{@const selectedHere = selected === index}
				{@const controls = controlsFor(ed.typeOf(node), false, touch)}
				{@const galleryPhoto =
					manualGallery &&
					!group &&
					!node.generatedChildren &&
					!ed.cardFeed(node) &&
					(controls.image ||
						!!item?.src ||
						(!leaf &&
							!controls.link &&
							node.presentation?.$type === 'page.atmo.presentation#image'))}
				{@const tileCard = manualGallery && !galleryPhoto && !group}
				{@const selectedPhoto = selectedHere && imageSlide(node)}
				{@const removable = selectedPhoto && !ed.contentOnly}
				{#snippet caption()}
					<EditLine
						label="Caption"
						value={node.label ?? ''}
						class="block field-sizing-content max-w-full min-w-0 truncate text-left"
						placeholder="Add caption"
						onstart={() => ed.select(node.id)}
						onchange={(label) => ed.setLabel(node, label)}
					/>
				{/snippet}
				{#if kind === 'carousel' && !ed.contentOnly && !offset}
					<button
						type="button"
						data-free
						aria-label="Insert before slide {i + 1}"
						class="insert-slide bg-base-50 text-base-800 hover:text-accent-600 dark:bg-base-800 dark:text-base-100 focus-visible:outline-accent-500 absolute top-1/2 z-20 grid size-8 -translate-1/2 cursor-pointer place-items-center rounded-full shadow-md ring-1 ring-current/15"
						style:left="calc(var(--gap) / -2)"
						onclick={(event) => {
							event.stopPropagation();
							onslot(section, { index });
						}}
					>
						<Icon img={Plus} size={16} />
					</button>
				{/if}
				<div
					data-node={node.id}
					class="element outline-accent-500"
					class:dragging={dragging === node.id}
					class:marked={target === node.id && dragging !== node.id}
					class:gallery={kind === 'gallery'}
					class:ticker={kind === 'marquee'}
					class:carousel={kind === 'carousel' || (manualGallery && !item && !message)}
					class:lowerGrip={(kind === 'carousel' || tileCard) &&
						(controls.text || node.label || controls.image)}
					role="button"
					tabindex="0"
					aria-label={group
						? `${ed.nameOf(node)} group, item ${offset + 1}`
						: `${ed.nameOf(node)} ${i + 1}`}
					aria-pressed={selectedHere}
					onclickcapture={(event) => {
						if (event.target instanceof Element && event.target.closest('a'))
							event.preventDefault();
					}}
					onclick={(event) => {
						event.stopPropagation();
						// With no image to anchor InlineCrop, open settings on the tile itself.
						ed.select(node.id, !!group || (galleryPhoto && !item?.src));
					}}
					onkeydown={(e) => keys(e, node)}
					use:photoDrop={{
						disabled: kind !== 'gallery',
						replace: galleryPhoto ? (file) => swap(node, file) : undefined,
						add: (files) => upload(ed, section, files)
					}}
				>
					{#if group && selectedHere}<span
							class="pointer-events-none absolute inset-x-1 bottom-2 z-10 mx-auto w-fit max-w-full truncate rounded-full bg-black/70 px-2 py-1 text-xs text-white"
						>
							{ed.nameOf(node)} group
						</span>{/if}
					{#if item}
						<Picture
							{item}
							{prefs}
							editing
							caption={!group && (selectedHere || (prefs.captions && item.caption))
								? caption
								: undefined}
						/>
						{#if !group && item.src}
							<InlineCrop {ed} {node} placement="tile" />
						{/if}
					{:else if group && message}
						<span class="missing p-2 text-center text-sm">{message}</span>
					{:else if kind === 'marquee' && leaf}
						<div
							class:line={controls.text || controls.link}
							class={[
								'ticker-content',
								prefs.size === 'Small'
									? 'text-lg'
									: prefs.size === 'Large'
										? 'text-[44px]'
										: 'text-[28px]'
							]}
						>
							{#if controls.text || controls.link}
								{@const data = ed.settingsOf(node)}
								{@const field = controls.kind === 'link' ? 'title' : 'text'}
								{@const fallback = String(data.domain || data.href || 'Write something…')}
								<div bind:this={lines[node.id]} class="max-w-full min-w-0">
									<EditLine
										label={controls.kind === 'link'
											? 'Title'
											: controls.kind === 'button'
												? 'Button text'
												: controls.kind === 'section'
													? 'Heading'
													: 'Text'}
										value={String(data[field] ?? '')}
										placeholder={fallback}
										class="block field-sizing-content max-w-full truncate text-left"
										onstart={() => ed.select(node.id)}
										onchange={(text) => {
											const error = ed.editCard(node, {
												...ed.settingsOf(node),
												[field]:
													text || (field === 'title' && data.showBackgroundImage ? fallback : '')
											});
											if (error) ed.say(error);
										}}
									/>
								</div>
							{:else}<TickerItem {leaf} editing />{/if}
						</div>
						{#if controls.image}<InlineCrop {ed} {node} placement="logo" />{/if}
					{:else if leaf}
						<BaseCard item={leaf.item} style={leaf.style} isEditing>
							{#if controls.text || controls.link || controls.social}
								<Leaf bind:this={views[node.id]} {ed} {node} {leaf} section={{ kind: 'grid' }} />
							{:else}
								<div inert class="pointer-events-none contents">
									<Body {leaf} section={{ kind: 'grid' }} />
								</div>
								{#if controls.image}<InlineCrop {ed} {node} />{:else if !group}<CardActions
										{ed}
										{node}
										row={false}
									/>{/if}
							{/if}
							<!-- Other card types already render their label through CardActions. -->
							{#if controls.image ? node.label || selectedHere : (controls.text || controls.link) && node.label}
								<div
									class={[
										'card-label text-base-900 dark:text-base-50 bg-base-200/50 dark:bg-base-900/50 absolute top-2 z-30 max-w-[calc(100%-3.25rem)] rounded-xl p-1 px-2 text-base font-semibold backdrop-blur-md',
										removable ? 'left-11' : 'left-2'
									]}
								>
									{@render caption()}
								</div>
							{/if}
						</BaseCard>
					{:else}<span class="text-sm opacity-60" class:missing={galleryPhoto}>
							{ed.nameOf(node)}
						</span>{/if}
					{#if selectedHere && group}
						{#if !ed.contentOnly}<button
								class="tool settings"
								type="button"
								data-remove
								aria-label="Remove {ed.nameOf(node)} group"
								title="Remove group"
								onclick={(event) => {
									event.stopPropagation();
									ed.remove(node.id);
								}}
							>
								<Icon img={Trash2} size={16} />
							</button>{/if}
					{:else if selectedHere && galleryPhoto}
						{#if !ed.contentOnly && !ed.settingsOpen}
							<button
								type="button"
								data-remove
								class="card-action absolute top-[5px] right-[5px] z-10"
								aria-label="Remove photo {i + 1}"
								title="Remove photo"
								onclick={(event) => {
									event.stopPropagation();
									ed.remove(node.id);
								}}
							>
								<Icon img={Trash2} size={16} />
							</button>
						{/if}
					{:else if removable}
						<button
							type="button"
							data-remove
							class="tool left-[5px] cursor-pointer"
							aria-label={`Delete ${ed.nameOf(node)}`}
							onclick={(event) => {
								event.stopPropagation();
								ed.remove(node.id);
							}}
						>
							<Icon img={X} size={16} />
						</button>
					{:else if selectedHere && !selectedPhoto && !(kind === 'gallery' && item?.src && !group)}
						<!-- A tile is deleted from its settings, even when it has no others. -->
						{#if controls.settings || (tileCard && !ed.contentOnly)}
							<button
								class="tool settings"
								type="button"
								aria-label="Settings"
								data-settings-button
								aria-expanded={ed.settingsOpen}
								onclick={(e) => {
									e.stopPropagation();
									ed.settingsOpen = !ed.settingsOpen;
								}}
							>
								<Icon img={Ellipsis} size={19} />
							</button>
						{/if}
					{/if}
					{#if nodes.length > 1}
						<span
							class="tool grip"
							aria-hidden="true"
							onpointerdown={(e) => {
								if (e.button !== 0 || dragging) return;
								e.preventDefault();
								e.stopPropagation();
								e.currentTarget.setPointerCapture(e.pointerId);
								dragging = node.id;
							}}
							onpointermove={drag}
							onpointerup={() => finish()}
							onpointercancel={() => finish(true)}
							onlostpointercapture={() => finish(true)}
						>
							<Icon img={GripVertical} size={18} />
						</span>
					{/if}
				</div>
			{/snippet}
		</Layout>
	{/if}
	{#if needsTools && kind !== 'gallery'}
		<div class="media-tools" class:chosen={!!active}>
			{#if active && !imageSlide(active) && !slides.some((s) => s.parent === active.id && s.group)}
				{@const image = ed.typeOf(active)?.cardType === 'image'}
				<!-- Only the buttons act; don't let a click in this group deselect their target. -->
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
				<div
					class="actions"
					role="group"
					aria-label={`${ed.nameOf(active)} ${selected + 1}`}
					onclick={(e) => e.stopPropagation()}
				>
					{#if kind === 'marquee' && controlsFor(ed.typeOf(active), false).link}
						{#key active.id}<TickerUrl {ed} node={active} />{/key}
					{/if}
					{#if image}
						<button
							type="button"
							aria-label="Replace image"
							title="Replace image"
							onclick={() => choose(active.id)}
						>
							<Icon img={Image} size={17} />
						</button>
					{/if}
					<button
						type="button"
						aria-label={`Delete ${ed.nameOf(active)}`}
						title="Delete"
						onclick={() => ed.remove(active.id)}
					>
						<Icon img={Trash2} size={17} />
					</button>
				</div>
			{/if}
			{#if kind !== 'carousel'}<div class="add" class:empty={!nodes.length}>
					{#if kind === 'marquee'}
						<button
							type="button"
							data-free
							onclick={(e) => {
								e.stopPropagation();
								onslot(section, cell, 'text');
							}}
						>
							<Icon img={Type} size={17} /><span>Text</span>
						</button>
						<button
							type="button"
							data-free
							onclick={(e) => {
								e.stopPropagation();
								onslot(section, cell, 'link');
							}}
						>
							<Icon img={Link} size={17} /><span>Link</span>
						</button>
					{/if}
					<button
						type="button"
						data-free
						onclick={(e) => {
							e.stopPropagation();
							choose();
						}}
					>
						<Icon img={Images} size={18} /><span>Images</span>
					</button>
				</div>{/if}
		</div>
	{/if}
</div>

<style>
	.editor {
		container-type: inline-size;
		position: relative;
		min-width: 0;
	}
	.editor :global(.media):has(> .strip-boundary) {
		position: relative;
	}
	/* Keep the insert button visible both at the start and after snapping to a slide. */
	.editor :global([data-layout='carousel']):has(.insert-slide) {
		--inset: calc(22px + var(--gap) / 2);
		padding-left: var(--inset);
		scroll-padding-left: var(--inset);
	}
	.editor :global(.tile):has(:global(.adjust)) {
		z-index: 1;
	}
	.editor :global(.tile):has(.gallery[aria-pressed='true']) {
		z-index: 2;
	}
	@media (hover: none) {
		.editor:not(:has(.element[aria-pressed='true'], :global(.adjust:focus))) :global(.adjust) {
			opacity: 0;
			pointer-events: none;
		}
	}
	.column-boundary,
	.frame-boundary,
	.gap-boundary,
	.strip-boundary {
		position: absolute;
		z-index: 11;
	}
	.column-boundary {
		top: min(50%, 8rem);
		right: calc(var(--gap) / -2);
	}
	.column-boundary.edge {
		right: 5px;
	}
	.gap-boundary.corner {
		left: auto;
		right: calc(var(--gap) / -2);
	}
	.gap-boundary.corner.edge {
		right: 24px;
	}
	.frame-boundary,
	.gap-boundary {
		left: 50%;
		bottom: 0;
	}
	.strip-boundary {
		left: 50%;
		top: min(78cqw, var(--height));
	}
	.editor:has(:global(.reposition), :global(.caption :focus))
		:is(.column-boundary, .gap-boundary, .frame-boundary, .strip-boundary) {
		display: none;
	}
	.editor.over {
		outline: 2px solid currentColor;
		outline-offset: 4px;
		border-radius: 12px;
		opacity: 0.72;
	}
	.element {
		position: absolute;
		inset: 0;
		cursor: pointer;
		user-select: none;
		border-radius: var(--radius);
		outline-offset: 1px;
	}
	.editor :global(.tile):has(> .gallery) {
		container: card gallery-tile / size;
	}
	/* The URL itself stays editable. Its extra hover hint must not intercept
	   Settings or Crop when focus returns to a selected tile. */
	.gallery[aria-pressed='true'] :global(.link-card .address-hint) {
		display: none;
	}
	/* A background Link owns the top-right crop toggle. Leave it beside Settings. */
	.gallery[aria-pressed='true'] :global(.with-background .crop-toggle) {
		right: 44px;
		top: 5px;
	}
	.gallery:has(:global(.with-background)):not(.lowerGrip) .grip {
		left: 5px;
		transform: none;
	}
	.gallery:has(:global(.link-card:not(.with-background) .link-icon)) .card-label {
		left: 52px;
		max-width: calc(100% - 94px);
	}
	.missing {
		display: grid;
		place-items: center;
		height: 100%;
	}
	/* Keep the visible target clear of the grip, center tap and adjustment handles. */
	@media (pointer: coarse) {
		@container gallery-tile (width >= 94px) and (height >= 128px) {
			.gallery [data-remove] {
				min-width: 44px;
				min-height: 44px;
			}
		}
	}
	/* Only the caption text should intercept taps, not the gradient over the photo. */
	.gallery :global(.caption) {
		pointer-events: none;
	}
	.gallery :global(.caption > *) {
		pointer-events: auto;
		min-height: 24px;
	}
	@container gallery-tile (height < 80px) {
		/* Anchor the caption to the tile, outside the picture's image clipping. */
		.gallery[aria-pressed='true'] :global(.picture) {
			position: static;
			height: 100%;
		}
		.gallery[aria-pressed='true'] ~ .gap-boundary {
			left: auto;
			right: 22px;
		}
		.gallery[aria-pressed='true'] :global(.caption) {
			inset: 41px 5px auto;
			width: fit-content;
			max-width: calc(100% - 50px);
			padding: 6px 8px;
			border-radius: 12px;
			background: #18181bd9;
		}
	}
	.element.carousel {
		border-radius: var(--radius-card, 18px);
	}
	.element.ticker {
		position: relative;
	}
	.ticker-content {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 72px;
		max-width: 90cqw;
		overflow: hidden;
		font-weight: 600;
		letter-spacing: -0.025em;
		line-height: 1.3;
		padding-inline: 4px;
	}
	/* Leave the entire line available for taps, even at the largest ticker size. */
	.ticker-content.line {
		padding-block: 38px 6px;
	}
	.element:focus-visible,
	.element[aria-pressed='true'],
	.element.marked {
		outline-width: 2px;
		outline-style: solid;
	}
	.element.marked {
		outline-width: 4px;
	}
	.element.dragging {
		opacity: 0.55;
	}
	.tool {
		display: grid;
		place-items: center;
		position: absolute;
		top: 5px;
		width: 32px;
		height: 32px;
		background: #18181bd9;
		color: white;
		backdrop-filter: blur(8px);
		border-radius: 100%;
		z-index: 10;
	}
	.settings {
		right: 5px;
		cursor: pointer;
	}
	.grip {
		left: 5px;
		cursor: grab;
		touch-action: none;
	}
	.carousel .grip {
		left: 50%;
		transform: translateX(-50%);
	}
	/* Keep the move handle clear of the card's centered edit action in short frames. */
	@container gallery-tile (height < 8rem) {
		.gallery.carousel:has(:global(.center-action)) .grip {
			left: 5px;
			transform: none;
		}
		.gallery :global(.edit-pill.center-action) {
			padding: 0.375rem;
		}
		.gallery :global(.center-action > span) {
			display: none;
		}
	}
	.lowerGrip .grip {
		top: auto;
		bottom: 5px;
	}
	.ticker-content :global(input),
	.element :global(.caption input),
	.card-label :global(input) {
		font: inherit;
		letter-spacing: inherit;
		text-shadow: inherit;
	}
	.element :global(:is(input, textarea, [contenteditable])) {
		user-select: text;
	}
	.element:has(:global(.reposition)) :is(.grip, .settings, :global(.caption), .card-label) {
		display: none;
	}
	.element:not([aria-pressed='true']) .grip {
		visibility: hidden;
	}
	@media (hover: hover) {
		.element:hover .grip {
			visibility: visible;
		}
		.element:hover {
			outline-style: solid;
			outline-width: 2px;
		}
	}
	/* Clear the section handle and insertion seam, including on flush galleries. */
	.gallery-add {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding-block: max(0px, 26px - var(--frame-pad, 24px)) 12px;
	}
	.gallery-add.empty {
		min-height: 156px;
		justify-content: center;
		gap: 4px;
		border: 1px dashed color-mix(in srgb, currentColor 36%, transparent);
		border-radius: 14px;
	}
	/* In edit mode the same corner belongs to Remove. Preview keeps the link badge. */
	.gallery :global(.jump) {
		display: none;
	}
	.media-tools {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 12px;
	}
	.editor[aria-label='carousel editor'] .media-tools {
		min-height: 36px;
	}
	.media-tools:has(.empty) {
		margin-top: 0;
	}
	.add {
		min-width: 0;
		flex: 1;
	}
	.add,
	.actions {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
	}
	.actions {
		max-width: 32rem;
		margin-inline: auto;
		gap: 2px;
	}
	.actions > :global(button) {
		display: grid;
		place-items: center;
		cursor: pointer;
		min-width: 36px;
		height: 36px;
		border-radius: 50%;
		background: color-mix(in srgb, currentColor 6%, transparent);
	}
	.actions > button:disabled {
		opacity: 0.3;
		cursor: default;
	}
	.actions > :global(button:enabled:hover),
	.add button:hover {
		background: color-mix(in srgb, currentColor 12%, transparent);
	}
	.add.empty {
		margin-top: 0;
	}
	.add button {
		display: flex;
		gap: 7px;
		align-items: center;
		justify-content: center;
		flex: 1;
		cursor: pointer;
		border: 1px dashed color-mix(in srgb, currentColor 36%, transparent);
		border-radius: 14px;
		min-height: 46px;
		font-size: 14px;
		font-weight: 500;
	}
	.empty button {
		min-height: 86px;
		flex-direction: column;
	}
	.empty button:only-child {
		min-height: 156px;
		gap: 12px;
	}
	@container (width < 520px) {
		.chosen .add button span {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.chosen .add button {
			gap: 0;
		}
		.chosen .add {
			gap: 2px;
		}
	}
	@container (width < 300px) {
		.add button {
			flex-direction: column;
			gap: 2px;
			font-size: 12px;
		}
		.actions > :global(button) {
			min-width: 32px;
		}
	}
</style>
