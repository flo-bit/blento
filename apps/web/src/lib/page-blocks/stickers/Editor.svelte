<script lang="ts">
	import { Icon, IconButton, Modal } from '@atmo-dev/kit';
	import { StickerPicker } from '@atmo-dev/kit/stickers';
	import { ArrowLeft, ArrowRight, Ellipsis, Sticker, Plus, X } from '@sketchyicons/svelte';
	import { patchBlock } from '#lib/page/blocks.ts';
	import type { EditorProps } from '../types.ts';
	import { getLibrary } from './picker.ts';
	import { pin, type Pin, type Provider } from './records.ts';
	import { upload, accepts } from '../media/upload.ts';
	import View from './View.svelte';
	let { ed, section, kind, leaves, options, touch }: EditorProps = $props();
	const library = getLibrary();
	let provider = $state.raw<Provider>();
	let file: HTMLInputElement;
	let open = $state(false);
	let origin = '';
	const items = $derived((section.children ?? []).flatMap((child) => leaves.get(child.id) ?? []));
	const pins = $derived(
		Array.isArray(options.pins) ? options.pins.flatMap((v) => pin(v) ?? []) : []
	);
	function pick() {
		origin = ed.open;
		provider = library();
		if (!provider || !StickerPicker) chooseFile();
		else open = true;
	}
	function chooseFile() {
		open = false;
		file.value = '';
		file.click();
	}
	function select(choice: Pin) {
		const ref = pin(choice);
		if (!ref || ed.open !== origin) return;
		if (pins.length >= 100) {
			ed.say('This sheet already has 100 stickers.');
			return;
		}
		const id = `pin-${crypto.randomUUID()}`;
		const node = patchBlock(section, { pins: [...pins.filter((p) => p.uri !== ref.uri), ref] });
		// The normal link is also useful to readers without a sticker renderer.
		node.children = [
			...(section.children ?? []),
			{
				id,
				kind: 'leaf',
				content: {
					$type: 'page.atmo.content#link',
					uri: ref.uri as `at://${string}`,
					title: ref.alt || ref.name
				}
			}
		];
		if (ed.replaceBlock(node)) {
			open = false;
			ed.select(id);
		}
	}
	function change(id: string, by: number) {
		const children = [...(section.children ?? [])];
		const i = children.findIndex((n) => n.id === id);
		if (i < 0 || i + by < 0 || i + by >= children.length) return;
		const [node] = children.splice(i, 1);
		if (by) children.splice(i + by, 0, node);
		const remaining = pins.filter((ref) =>
			children.some(
				(n) => n.content?.$type === 'page.atmo.content#link' && n.content.uri === ref.uri
			)
		);
		const next = { ...section, children };
		if (
			ed.replaceBlock(
				remaining.length === pins.length
					? next
					: patchBlock(next, { pins: remaining.length ? remaining : undefined })
			)
		)
			ed.select(by ? id : null);
	}
</script>

<View {kind} id={section.id} {items} {options} isMobile={ed.arrangement === 'default'}>
	{#snippet tool(id, art, reference)}
		{@const index = items.findIndex((i) => i.id === id)}
		<div data-node={id} class="group/pin relative size-full" class:z-20={ed.selected === id}>
			<button
				type="button"
				class="size-full cursor-pointer rounded-2xl focus-visible:outline-2"
				aria-label="Sticker {index + 1}"
				aria-pressed={ed.selected === id}
				onclick={(e) => {
					e.stopPropagation();
					ed.select(ed.selected === id ? null : id);
				}}
			>
				{@render art()}
			</button>
			<div
				class={[
					'absolute -top-3 -right-2 -left-2 flex justify-between',
					ed.selected !== id &&
						'pointer-events-none opacity-0 group-focus-within/pin:pointer-events-auto group-focus-within/pin:opacity-100',
					!touch && 'group-hover/pin:pointer-events-auto group-hover/pin:opacity-100'
				]}
			>
				<IconButton
					label="Remove sticker"
					size="sm"
					class="dark:bg-base-800! bg-white! shadow-sm"
					onclick={(e) => {
						e.stopPropagation();
						change(id, 0);
					}}
				>
					<Icon img={X} size={15} />
				</IconButton>
				{#if !reference}<IconButton
						label="Sticker settings"
						size="sm"
						data-settings-button
						class="dark:bg-base-800! bg-white! shadow-sm"
						onclick={(e) => {
							e.stopPropagation();
							ed.select(id, true);
						}}
					>
						<Icon img={Ellipsis} size={15} />
					</IconButton>{/if}
			</div>
			{#if ed.selected === id && items.length > 1}<div
					class="dark:bg-base-800 absolute -bottom-4 left-1/2 flex -translate-x-1/2 rounded-full bg-white shadow-sm"
				>
					<IconButton
						label="Move sticker left"
						size="sm"
						disabled={index === 0}
						onclick={(e) => {
							e.stopPropagation();
							change(id, -1);
						}}
					>
						<Icon img={ArrowLeft} size={14} />
					</IconButton>
					<IconButton
						label="Move sticker right"
						size="sm"
						disabled={index === items.length - 1}
						onclick={(e) => {
							e.stopPropagation();
							change(id, 1);
						}}
					>
						<Icon img={ArrowRight} size={14} />
					</IconButton>
				</div>{/if}
		</div>
	{/snippet}
	{#snippet add()}
		<button
			type="button"
			class={[
				'group/add flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-current/25 text-sm font-medium transition-colors hover:bg-current/5',
				items.length ? 'size-12 rounded-full' : 'min-h-28 w-full flex-col'
			]}
			aria-label="Add sticker"
			onclick={pick}
		>
			{#if items.length}<Icon img={Plus} size={19} />{:else}<Icon
					img={Sticker}
					size={32}
					class="-rotate-12 group-hover/add:rotate-6 motion-safe:transition-transform"
				/>Add sticker{/if}
		</button>
	{/snippet}
</View>
<input
	hidden
	type="file"
	accept={accepts}
	multiple
	bind:this={file}
	onchange={() => {
		if (origin === ed.open && file.files?.length) upload(ed, section, [...file.files]);
	}}
/>
{#if open && StickerPicker}
	<Modal title="Add sticker" bind:open>
		<StickerPicker
			{provider}
			sources={['created', 'saved']}
			onupload={chooseFile}
			onselect={select}
		/>
	</Modal>
{/if}
