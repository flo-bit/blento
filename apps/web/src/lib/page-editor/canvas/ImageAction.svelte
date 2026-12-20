<script module lang="ts">
	import type { Snippet } from 'svelte';
	// The card owns the file picker and crop gesture, even when their buttons
	// are shown alongside the rest of the selected card's settings.
	export const IMAGE_MENU = Symbol('image-menu');
	export type ImageMenu = Map<string, Snippet>;
</script>

<script lang="ts">
	import { getContext } from 'svelte';
	import { Button, Icon, Textarea } from '@atmo-dev/kit';
	import { Crop, Image, PenLine } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { accepts, validImage } from '#lib/page-blocks/media/upload.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import type { ImageChange } from '../image-changes.ts';
	import LinkImage from '../ui/LinkImage.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import { photoDrop } from './photo-drop.ts';

	let {
		ed,
		node,
		crop,
		externalDrop,
		card = false,
		active = false,
		anchor = $bindable(),
		decorative = false
	}: {
		ed: EditorState;
		node: PageNode;
		crop: () => void;
		externalDrop: boolean;
		card?: boolean;
		active?: boolean;
		anchor?: HTMLButtonElement;
		decorative?: boolean;
	} = $props();
	const menu = getContext<ImageMenu>(IMAGE_MENU);
	let picker = $state<HTMLInputElement>();
	let link = $state<LinkImage>();
	let open = $state(false);
	let cropping = false;
	let picking: ImageChange | undefined;
	const preview = $derived(ed.typeOf(node)?.type === 'link');
	const selected = $derived(ed.selected === node.id);
	const expanded = $derived(card ? selected && ed.settingsOpen : open);
	$effect(() => {
		if (!selected || ed.settingsOpen) open = false;
	});
	$effect(() => {
		if (!card) return;
		const id = node.id;
		menu.set(id, tools);
		return () => {
			if (menu.get(id) === tools) menu.delete(id);
		};
	});
	function close() {
		if (card) ed.settingsOpen = false;
		else open = false;
	}

	function replace(file: File) {
		if (preview) return link?.upload(file);
		apply(ed.imageChanges.begin(node), file);
	}
	function apply(change: ImageChange, file?: File) {
		const target = change.current();
		change.cancel();
		if (!file || !target) return;
		if (!validImage(file)) return ed.say('Choose a PNG, JPEG, GIF, WebP or SVG up to 10 MB.');
		ed.addImageFile(file, target);
	}
	function alt(value: string) {
		const current = ed.find(node.id)?.node;
		if (!current || ed.typeOf(current)?.cardType !== 'image') return;
		const error = ed.editCard(current, { ...ed.settingsOf(current), alt: value });
		if (error) ed.say(error);
	}
	let origin: { x: number; y: number } | undefined;
	function moved(event: MouseEvent) {
		return !origin || Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 6;
	}
</script>

<button
	bind:this={anchor}
	type="button"
	data-draggable
	aria-label="Edit image"
	aria-expanded={expanded}
	data-settings-button={card ? 'center' : undefined}
	class="edit-image absolute inset-0 grid size-full cursor-pointer place-items-center rounded-[inherit]"
	hidden={active}
	use:photoDrop={{ disabled: externalDrop || active, replace }}
	onpointerdown={(e) => {
		origin = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : undefined;
	}}
	onpointermove={(e) => {
		if (e.buttons && moved(e)) origin = undefined;
	}}
	onpointercancel={() => (origin = undefined)}
	onclick={(e) => {
		e.stopPropagation();
		if (e.detail && moved(e)) return;
		if (card) return ed.select(node.id, !expanded);
		ed.select(node.id);
		cropping = false;
		open = !open;
	}}
>
	<span class="edit-pill pointer-events-none">
		<Icon img={PenLine} size={18} /><span>Edit image</span>
	</span>
</button>
{#if preview}
	<LinkImage {ed} {node} bind:this={link} />
{:else}
	<input
		hidden
		type="file"
		accept={accepts}
		bind:this={picker}
		aria-label="Choose replacement image"
		oncancel={() => {
			picking?.cancel();
			picking = undefined;
		}}
		onchange={(event) => {
			if (picking) apply(picking, event.currentTarget.files?.[0]);
			picking = undefined;
		}}
	/>
{/if}
{#snippet tools()}
	<div class="flex gap-2">
		<Button
			class="flex-1"
			onclick={() => {
				close();
				if (preview) link?.pick();
				else if (picker) {
					picking = ed.imageChanges.begin(node);
					picker.value = '';
					picker.click();
				}
			}}
		>
			<Icon img={Image} size={16} />Replace
		</Button>
		<Button
			variant="secondary"
			class="flex-1"
			onclick={() => {
				cropping = true;
				close();
				crop();
			}}
		>
			<Icon img={Crop} size={16} />Crop
		</Button>
	</div>
{/snippet}
{#if selected && !card}
	<Sheet
		title="Edit image"
		{anchor}
		toggleAnchor
		side="center"
		bind:open
		onCloseAutoFocus={(event) => {
			if (cropping) event.preventDefault();
			else anchor?.focus({ preventScroll: true });
		}}
	>
		<div class="grid gap-3">
			{@render tools()}
			{#if !preview && !decorative}
				<label class="grid gap-1 text-sm font-medium">
					Alt text
					<Textarea
						rows={3}
						value={String(ed.settingsOf(node).alt ?? '')}
						oninput={(e) => alt(e.currentTarget.value)}
					/>
				</label>
			{/if}
		</div>
	</Sheet>
{/if}

<style>
	.edit-image {
		container-type: size;
		font-family: system-ui, sans-serif;
		opacity: 0;
	}
	.edit-image:focus-visible:not([aria-expanded='true']) {
		opacity: 1;
		outline: 2px solid white;
		outline-offset: -4px;
		background: #0003;
	}
	@media (hover: hover) and (pointer: fine) {
		.edit-image:hover:not([aria-expanded='true']) {
			opacity: 1;
			background: #0003;
		}
	}
	/* Keep text and captions independently editable above a background image. */
	:global(.with-background .link-content):has(~ .edit-image),
	:global(.picture):has(~ .edit-image) :global(.caption) {
		z-index: 1;
	}
	.edit-image:not([data-settings-button]):is(:hover, :focus-visible)
		~ :global(.card-action.on-hover:not(:focus-visible)) {
		opacity: 0 !important;
	}
	.edit-image[aria-expanded='true'] ~ :global(.photo-actions),
	.edit-image[aria-expanded='true'] ~ :global(.card-action) {
		visibility: hidden;
	}
	.edit-image:has(:global(.photo-drop)) {
		opacity: 1;
	}
	.edit-image:has(:global(.photo-drop)) > span {
		visibility: hidden;
	}
	@container (width < 175px) or (height < 110px) {
		.edit-image > span {
			padding: 0.5rem 0.75rem;
			font-size: 0.8125rem;
			gap: 0.35rem;
		}
	}
	@container (width < 125px) or (height < 48px) {
		.edit-image > span {
			padding: 0.375rem;
		}
		.edit-image > span > span {
			display: none;
		}
	}
</style>
