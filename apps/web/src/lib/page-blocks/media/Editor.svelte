<script lang="ts">
	import { tick } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import {
		Images,
		Plus,
		Type,
		Link,
		GripVertical,
		ChevronLeft,
		ChevronRight,
		Ellipsis,
		Trash2,
		Image
	} from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { EditorProps } from '../types.ts';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import Body from '#lib/atmo/view/Body.svelte';
	import Leaf from '#lib/page-editor/canvas/Leaf.svelte';
	import EditLine from '#lib/page-editor/canvas/EditLine.svelte';
	import CardActions from '#lib/page-editor/canvas/CardActions.svelte';
	import { controlsFor } from '#lib/page-editor/canvas/controls.ts';
	import { getPageHost } from '#lib/page/context.ts';
	import { photo, preferences } from './media.ts';
	import { accepts, upload, validImage } from './upload.ts';
	import Layout from './Layout.svelte';
	import Picture from './Picture.svelte';
	import TickerItem from './TickerItem.svelte';
	let { ed, section, kind, options, leaves, onslot, onkey, touch }: EditorProps = $props();
	const host = getPageHost();
	let prefs = $derived(preferences(options));
	let nodes = $derived(section.children ?? []);
	let selected = $derived(nodes.findIndex((node) => node.id === ed.selected));
	let active = $derived(nodes[selected]);
	let photos = $derived(
		nodes.map((node) => {
			const leaf = leaves.get(node.id);
			return leaf && kind === 'gallery' ? photo(leaf, host) : null;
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
	let origin: { page: string; id: string; replace?: string } | undefined;
	const cell = { x: 0, y: 0, width: 1, height: 1 };
	function choose(replace?: string) {
		origin = { page: ed.open, id: section.id, replace };
		const picker = replace ? replacement : input;
		picker.value = '';
		picker.click();
	}
	function receive(files: FileList | null, replace = false) {
		if (!files?.length || (origin && (origin.page !== ed.open || origin.id !== section.id))) return;
		if (replace) {
			const old = nodes.find((node) => node.id === origin?.replace);
			if (old && validImage(files[0])) ed.addImageFile(files[0], old);
			else ed.say('Choose an image up to 10 MB.');
		} else upload(ed, section, Array.from(files));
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
		ed.moveChild(node, by);
		ed.select(node.id);
		void tick().then(() => reveal(node.id, true));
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
	function drag(e: PointerEvent) {
		if (!dragging) return;
		const hover = document
			.elementFromPoint(e.clientX, e.clientY)
			?.closest<HTMLElement>('[data-media-id]');
		target = hover && wrapper.contains(hover) ? (hover.dataset.mediaId ?? null) : null;
	}
	function finish(cancel = false) {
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
	{#if nodes.length}
		<Layout
			{kind}
			{prefs}
			ids={nodes.map((node) => node.id)}
			ratios={photos.map((p) => p?.ratio ?? 0)}
			editing
		>
			{#snippet children(i)}
				{@const node = nodes[i]}
				{@const leaf = leaves.get(node.id) ?? null}
				{@const item = photos[i]}
				{@const selectedHere = selected === i}
				{@const controls = controlsFor(ed.typeOf(node), false, touch)}
				<div
					data-node={node.id}
					class="element outline-accent-500"
					class:dragging={dragging === node.id}
					class:marked={target === node.id && dragging !== node.id}
					class:ticker={kind === 'marquee'}
					class:carousel={kind === 'carousel'}
					role="button"
					tabindex="0"
					aria-label={`${ed.nameOf(node)} ${i + 1}`}
					aria-pressed={selectedHere}
					onclickcapture={(event) => {
						if (event.target instanceof Element && event.target.closest('a'))
							event.preventDefault();
					}}
					onclick={(event) => {
						event.stopPropagation();
						ed.select(node.id);
					}}
					onkeydown={(e) => keys(e, node)}
				>
					{#if kind === 'gallery' && item}
						<Picture {item} {prefs} editing />
					{:else if kind === 'marquee' && leaf}
						<div
							class={[
								'ticker-content',
								prefs.size === 'Small'
									? 'text-lg'
									: prefs.size === 'Large'
										? 'text-[44px]'
										: 'text-[28px]'
							]}
						>
							{#if controls.text}
								<div bind:this={lines[node.id]} class="min-w-0 flex-1">
									<EditLine
										label="Text"
										value={String(leaf.item.cardData.text ?? '')}
										placeholder="Write something…"
										class="block w-full truncate text-left"
										onstart={() => ed.select(node.id)}
										onchange={(text) => {
											const error = ed.editCard(node, { ...ed.settingsOf(node), text });
											if (error) ed.say(error);
										}}
									/>
								</div>
							{:else if controls.link && selectedHere}
								<div class="relative w-72 min-w-0 pt-9 text-base">
									<Leaf {ed} {node} {leaf} section={{ kind: 'links' }} />
								</div>
							{:else}<TickerItem {leaf} editing />{/if}
						</div>
					{:else if leaf}
						<BaseCard item={leaf.item} style={leaf.style} isEditing>
							{#if controls.text || controls.link || controls.social}
								<Leaf bind:this={views[node.id]} {ed} {node} {leaf} section={{ kind: 'grid' }} />
							{:else}
								<div inert class="pointer-events-none contents">
									<Body {leaf} section={{ kind: 'grid' }} />
								</div>
								{#if !controls.image}<CardActions {ed} {node} row={false} />{/if}
							{/if}
						</BaseCard>
					{:else}<span class="text-sm opacity-60">{ed.nameOf(node)}</span>{/if}
					{#if selectedHere}
						{#if controls.settings}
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
	{#if active}
		{@const image = ed.typeOf(active)?.cardType === 'image'}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="actions" class:photos={kind === 'gallery'} onclick={(e) => e.stopPropagation()}>
			{#if nodes.length > 1}
				<button
					type="button"
					disabled={selected === 0}
					aria-label="Move earlier"
					title="Move earlier"
					onclick={() => move(active, -1)}
				>
					<Icon img={ChevronLeft} size={18} />
				</button>
				<button
					type="button"
					disabled={selected === nodes.length - 1}
					aria-label="Move later"
					title="Move later"
					onclick={() => move(active, 1)}
				>
					<Icon img={ChevronRight} size={18} />
				</button>
			{/if}
			{#if image}
				{#if kind !== 'marquee'}
					{#key active.id}<EditLine
							label="Caption"
							value={active.label ?? ''}
							class="min-w-0 flex-1 truncate px-2 text-left text-sm"
							placeholder="Add caption"
							onstart={() => {}}
							onchange={(label) => ed.setLabel(active, label)}
						/>{/key}
				{/if}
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
	<div class="add" class:empty={!nodes.length}>
		{#if kind === 'marquee'}
			<button
				type="button"
				data-free
				onclick={(e) => {
					e.stopPropagation();
					onslot(section, cell, 'text');
				}}
			>
				<Icon img={Type} size={17} />Text
			</button>
			<button
				type="button"
				data-free
				onclick={(e) => {
					e.stopPropagation();
					onslot(section, cell, 'link');
				}}
			>
				<Icon img={Link} size={17} />Link
			</button>
		{/if}
		{#if kind === 'carousel'}
			<button
				type="button"
				data-free
				onclick={(e) => {
					e.stopPropagation();
					onslot(section, cell);
				}}
			>
				<Icon img={Plus} size={18} />Add card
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
			<Icon img={Images} size={kind === 'gallery' && !nodes.length ? 26 : 18} />
			{kind === 'marquee'
				? 'Images'
				: kind === 'gallery' && !nodes.length && !touch
					? 'Choose or drop photos'
					: 'Add photos'}
		</button>
	</div>
</div>

<style>
	.editor {
		container-type: inline-size;
		position: relative;
		min-width: 0;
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
	.add,
	.actions {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		margin-top: 12px;
	}
	.actions {
		max-width: 32rem;
		margin-inline: auto;
		gap: 2px;
	}
	.actions.photos {
		position: sticky;
		/* Keep caption, replace and remove above the floating Add button on narrow screens. */
		bottom: max(5rem, calc(env(safe-area-inset-bottom) + 3.5rem));
		z-index: 11;
		background: var(--color-base-50, #fafafa);
		color: var(--color-base-950, #09090b);
		padding: 4px 6px;
		border-radius: 99px;
		box-shadow: 0 1px 8px #0002;
	}
	@media (min-width: 62rem) {
		.actions.photos {
			bottom: 1rem;
		}
	}
	:global(.dark) .actions.photos {
		background: var(--color-base-900, #18181b);
		color: var(--color-base-50, #fafafa);
	}
	.actions > button {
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
	.actions > button:enabled:hover,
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
	@container (width < 300px) {
		.add button {
			flex-direction: column;
			gap: 2px;
			font-size: 12px;
		}
		.actions > button {
			min-width: 32px;
		}
	}
</style>
