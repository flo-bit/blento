<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { untrack } from 'svelte';
	import { Image, PenLine, Tag } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Item } from '#lib/types.ts';
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import CardFields from '../ui/CardFields.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import EditLine from './EditLine.svelte';
	import InlineCrop from './InlineCrop.svelte';
	import { controlsFor } from './controls.ts';

	let {
		ed,
		node,
		row,
		contextual = true,
		mapDraft = $bindable()
	}: {
		ed: EditorState;
		node: PageNode;
		row: boolean;
		contextual?: boolean;
		mapDraft?: Record<string, unknown>;
	} = $props();
	let controls = $derived(controlsFor(ed.typeOf(node), !row));
	let selected = $derived(ed.selected === node.id);
	let identity = $derived(
		!row &&
			controls.kind === 'bigsocial' &&
			['signature', 'profile'].includes(String((node.style as { look?: string })?.look))
	);
	let anchor = $state<HTMLButtonElement>();
	let open = $state(false);
	let file = $state<HTMLInputElement>();
	let replacement = $state<Item>();
	const music = $derived(
		[
			'spotify-list-embed',
			'apple-music-embed',
			'soundcloud-embed',
			'bandcamp-embed',
			'plyr-fm',
			'plyr-fm-collection'
		].includes(controls.kind)
	);
	const hint = $derived(
		contextual && (controls.source || controls.replace) && (music ? 'Change music' : 'Edit source')
	);
	let action = $derived(
		controls.target ||
			(controls.image ? 'Replace image' : music && contextual ? 'Change music' : 'Change source')
	);
	// In List the timer caption sits inside a BaseCard stacking context. Keep
	// the invisible hit area underneath so the label still receives clicks.
	let timer = $derived(row && ['clock', 'countdown'].includes(controls.kind));
	const wholeCard = $derived(controls.target && controls.kind !== 'mapLocation');
	let editingNode: PageNode | undefined;
	function previewPin(value?: Record<string, unknown>) {
		// The sheet can remain mounted during its closing animation.
		if (untrack(() => open)) mapDraft = value;
	}
	function setOpen(next: boolean) {
		if (next) editingNode = node;
		else if (open && mapDraft && editingNode === ed.find(node.id)?.node) {
			// Click-away and Done commit the last valid pin once. Cancel clears the
			// preview first; history changes must never write a stale pin back.
			const message = ed.editCard(node, { ...ed.settingsOf(node), ...mapDraft });
			if (message) ed.say(message);
		}
		if (!next) mapDraft = undefined;
		open = next;
	}
	$effect(() => {
		if (!selected || ed.settingsOpen) untrack(() => setOpen(false));
	});
	function activate(event: MouseEvent) {
		event.stopPropagation();
		ed.select(node.id);
		if (controls.image && file) {
			file.value = '';
			file.click();
		} else if (controls.replace) {
			const definition = CardDefinitionsByType[controls.kind];
			const item: Item = {
				id: node.id,
				x: 0,
				y: 0,
				w: 2,
				h: 2,
				mobileX: 0,
				mobileY: 0,
				mobileW: 4,
				mobileH: 4,
				cardType: controls.kind,
				cardData: {}
			};
			definition.createNew?.(item);
			replacement = item;
		} else setOpen(!open);
	}
	function replace(image?: File) {
		if (!image) return;
		if (!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(image.type) || image.size > 10 * 1024 * 1024)
			return ed.say('Choose an image under 10 MB.');
		ed.addImageFile(image, node);
	}
</script>

{#if controls.fluid}
	<EditLine
		value={String(ed.settingsOf(node).text ?? '')}
		label="Text"
		onstart={() => ed.select(node.id)}
		class="absolute inset-0 size-full text-center text-transparent focus:bg-black focus:text-3xl focus:font-bold focus:text-white"
		onchange={(text) => {
			const message = ed.editCard(node, { ...ed.settingsOf(node), text });
			if (message) ed.say(message);
		}}
	/>
{:else if controls.image || controls.target || controls.source || controls.replace}
	{#if controls.image}
		<InlineCrop {ed} {node} />
		<input
			hidden
			type="file"
			aria-label="Replacement image"
			accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
			bind:this={file}
			onchange={(event) => replace(event.currentTarget.files?.[0])}
		/>
	{/if}
	<button
		type="button"
		bind:this={anchor}
		data-draggable={wholeCard ? '' : undefined}
		aria-label={action}
		title={action}
		class={wholeCard
			? ['absolute inset-0 cursor-pointer rounded-[inherit]', timer && '-z-1']
			: [
					'card-action absolute bottom-3',
					hint && 'context-action',
					row && 'compact',
					identity ? 'right-3' : 'left-3',
					!selected && 'on-hover'
				]}
		onclick={activate}
	>
		{#if !wholeCard}<Icon img={controls.image ? Image : PenLine} size={16} />{/if}
		{#if hint}<span class="action-label">{hint}</span>{/if}
	</button>
	{#if replacement && controls.replace}
		{@const Modal = controls.replace}
		<Modal
			bind:item={replacement}
			oncancel={() => (replacement = undefined)}
			oncreate={() => {
				const message = ed.editCard(node, $state.snapshot(replacement!.cardData));
				if (message) ed.say(message);
				replacement = undefined;
			}}
		/>
	{:else if selected && !controls.image && !controls.replace}
		<Sheet
			title={action}
			{anchor}
			toggleAnchor
			bind:open={() => open, setOpen}
			side={controls.target && !row ? 'right' : 'bottom'}
		>
			<div class="grid gap-3">
				{#key ed.historyRevision}<CardFields
						{ed}
						{node}
						primary
						onpreview={controls.kind === 'mapLocation' ? previewPin : undefined}
						onclose={() => setOpen(false)}
					/>{/key}
			</div>
		</Sheet>
	{/if}
{/if}

{#if controls.label && !(timer && node.label)}
	{@const title = ed.typeOf(node)?.caption === 'title'}
	<EditLine
		label="Label"
		value={title ? String(ed.settingsOf(node).label ?? '') : (node.label ?? '')}
		class="card-label absolute top-3 left-3 z-10 max-w-[calc(100%-1.5rem)] truncate rounded-xl px-2! py-1! text-left text-base font-semibold backdrop-blur-md"
		emptyClass={'card-action absolute z-10 ' +
			(timer
				? 'left-1/2 -top-3 -translate-x-1/2'
				: identity
					? 'right-3 top-1/2 -translate-y-1/2'
					: 'left-3 top-3') +
			(selected ? '' : ' on-hover')}
		onstart={() => ed.select(node.id)}
		onchange={(label) => {
			if (!title) return ed.setLabel(node, label);
			const error = ed.editCard(node, { ...ed.settingsOf(node), label });
			if (error) ed.say(error);
		}}
	>
		{#snippet empty()}<Icon img={Tag} size={15} />{/snippet}
	</EditLine>
{:else if !controls.label && !row && node.label}
	<div
		class="card-label absolute top-2 left-2 max-w-[calc(100%-1rem)] rounded-xl px-2 py-1 font-semibold"
	>
		{node.label}
	</div>
{/if}
