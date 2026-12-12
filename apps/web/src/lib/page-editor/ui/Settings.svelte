<script lang="ts">
	// The settings of one element or section: what is not text on the page. An element's own
	// settings are Blento's settings component for its card type, on an `Item` that is written back
	// into the node through the core (`editCard`, a difference write: fields it does not know stay).
	// Then the colour and Delete. Sections: their layout, list source, width, order.
	import { untrack } from 'svelte';
	import {
		Icon,
		IconButton,
		Input,
		Label,
		Select,
		ToggleGroup,
		ToggleGroupItem
	} from '@atmo-dev/kit';
	import { ArrowDown, ArrowUp, Trash2 } from '@sketchyicons/svelte';
	import CardLayout from './CardLayout.svelte';
	import SocialEditor from './SocialEditor.svelte';
	import { readSocial } from '../../page/social.ts';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { COUNTS, readList, type Source } from '@atmo-dev/kit/page-editor/core';
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import ColorSelect from '#lib/components/ui/ColorSelect.svelte';
	import { nodeColor } from '#lib/page/theme.ts';
	import type { Item } from '#lib/types.ts';
	import { sections } from '../../page/sections.ts';
	import { cellOf, kindOf } from '../document.ts';
	import { presetsFor } from '../canvas/rules.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let {
		ed,
		node,
		fixed = false,
		touch = false
	}: {
		ed: EditorState;
		node: PageNode;
		/** Sizes are in the card bar on touch. */
		touch?: boolean;
		/** The node stays where it is: no moving, no deleting. */
		fixed?: boolean;
	} = $props();

	const id = $props.id();
	let where = $derived(ed.find(node.id));
	let isSection = $derived(!where?.parent);
	let kind = $derived(kindOf(node));
	let type = $derived(isSection ? undefined : ed.typeOf(node));
	let definition = $derived(type ? CardDefinitionsByType[type.cardType] : undefined);
	let editable = $derived(type?.level === 'content');
	let surface = $derived(
		(node.style?.surface as string | undefined) ?? type?.defaultColor ?? 'base'
	);
	// The card's colour as the current editors name it: a role, or a palette colour (`custom`).
	const PALETTE = [
		'red',
		'orange',
		'amber',
		'yellow',
		'lime',
		'green',
		'emerald',
		'teal',
		'cyan',
		'sky',
		'blue',
		'indigo',
		'violet',
		'purple',
		'fuchsia',
		'pink',
		'rose'
	].map((label) => ({ label, class: `text-${label}-500` }));
	let own = $derived(node.style?.color ? nodeColor(node.style.color) : {});
	let colorMode = $derived(
		own.name || own.style
			? 'custom'
			: surface === 'accent' || surface === 'transparent'
				? surface
				: 'base'
	);
	let lastCustom = $state('rose');
	let custom = $derived(PALETTE.find((entry) => entry.label === own.name));
	function setMode(mode: string) {
		if (mode === colorMode) return;
		if (mode === 'custom') return ed.setCardColor(node, lastCustom);
		if (own.name) lastCustom = own.name;
		ed.setCardColor(node, mode);
	}
	// Size presets on a mouse (touch has them in the card bar), as the current editors offer them.
	let inGrid = $derived(!!where?.parent && sections[kindOf(where.parent)].view === 'grid');
	// Plain rows use their own typography and surfaces, not the grid card's styling.
	let cardSurface = $derived(
		inGrid || ['clock', 'countdown', 'image'].includes(type?.cardType ?? '')
	);
	let presets = $derived(
		inGrid && type?.size?.resizable !== false
			? presetsFor(definition, ed.arrangement === 'default')
			: []
	);
	let cell = $derived(cellOf(node, ed.arrangement));
	let list = $derived(kind === 'list' ? readList(node as never) : undefined);

	// The element's settings as Blento's settings components edit them.
	let item = $state<Item>(shim());
	function shim(): Item {
		return {
			id: node.id,
			x: 0,
			y: 0,
			w: 2,
			h: 2,
			mobileX: 0,
			mobileY: 0,
			mobileW: 4,
			mobileH: 4,
			cardType: type?.cardType ?? '',
			cardData: structuredClone(ed.settingsOf(node)),
			color: surface
		};
	}
	let error = $state('');
	// svelte-ignore state_referenced_locally
	let written = JSON.stringify(item.cardData);
	$effect(() => {
		const next = JSON.stringify(item.cardData);
		untrack(() => {
			if (next === written || !editable) return;
			const data = $state.snapshot(item.cardData) as Record<string, unknown>;
			// A picture chosen in this browser: uploaded by the save (an `uploadImage` task).
			const image = data.image as { blob?: Blob } | undefined;
			if (type?.cardType === 'image' && image?.blob) {
				written = next;
				ed.addImageFile(new File([image.blob], 'image', { type: image.blob.type }), node);
				return;
			}
			const message = ed.editCard(node, data);
			error = message ?? '';
			if (!message) written = next;
		});
	});
</script>

<div class="grid gap-4">
	{#if isSection}
		{#if kind === 'grid' || kind === 'links'}
			<CardLayout {ed} {node} />
		{:else if kind === 'list' && list}
			<div class="grid gap-1.5">
				<Label for="{id}-source">Shows</Label>
				<Select
					id="{id}-source"
					value={list.source ?? ''}
					onchange={(event) => ed.editList(node, { source: event.currentTarget.value as Source })}
				>
					<option value="posts">Bluesky posts</option>
					<option value="blog">Blog posts</option>
					<option value="events">Events</option>
				</Select>
			</div>
			<Select
				aria-label="How many"
				value={String(list.count ?? 5)}
				onchange={(event) => ed.editList(node, { count: Number(event.currentTarget.value) })}
			>
				{#each COUNTS as count (count)}<option value={String(count)}>
						The latest {count}
					</option>{/each}
			</Select>
		{:else if kind === 'text'}
			<ToggleGroup
				class="w-fit"
				aria-label="Width"
				bind:value={
					() => (node.style?.width === 'narrow' ? 'narrow' : 'wide'),
					(value) => void (value && ed.setWidth(node, value === 'narrow' ? 'narrow' : 'normal'))
				}
			>
				<ToggleGroupItem value="narrow">Narrow</ToggleGroupItem>
				<ToggleGroupItem value="wide">Wide</ToggleGroupItem>
			</ToggleGroup>
		{:else if kind !== 'profile'}
			<p class="text-base-600 dark:text-base-400 text-[.8125rem]">
				Made in another app. It stays as it is.
			</p>
		{/if}
	{:else if type?.cardType === 'bigsocial' && type.type !== 'germ'}
		<SocialEditor
			initial={readSocial(node)}
			grid={inGrid}
			oncancel={() => (ed.settingsOpen = false)}
			onsave={(group) => {
				const message = ed.saveSocial(group, node);
				if (!message) ed.settingsOpen = false;
				return message;
			}}
		/>
	{:else if editable && definition?.settingsComponent}
		<definition.settingsComponent bind:item onclose={() => (ed.settingsOpen = false)} />
	{:else if !editable}
		<p class="text-base-600 dark:text-base-400 text-[.8125rem]">
			{type
				? 'Shown as published. Move, resize or delete it here.'
				: 'Made in another app. It stays as it is.'}
		</p>
	{/if}

	{#if error}
		<p role="alert" class="text-[.8125rem] text-red-700 dark:text-red-400">{error}</p>
	{/if}

	{#if !isSection && type && definition?.canHaveLabel && type.level !== 'cell' && (inGrid || type.cardType === 'clock' || type.cardType === 'countdown')}
		<div class="grid gap-1.5">
			<Label for="{id}-label">Label</Label>
			{#if editable && type.caption === 'title'}
				<Input
					id="{id}-label"
					bind:value={
						() => String(item.cardData.label ?? ''), (value) => (item.cardData.label = value)
					}
					placeholder="Shown on the card"
				/>
			{:else}
				<Input
					id="{id}-label"
					value={node.label ?? ''}
					placeholder="Shown on the card"
					oninput={(event) => ed.setLabel(node, event.currentTarget.value)}
				/>
			{/if}
		</div>
	{/if}

	{#if !isSection && type && cardSurface && definition?.allowSetColor !== false}
		<div class="grid gap-2">
			<ToggleGroup
				class="w-fit"
				aria-label="Colour"
				bind:value={() => colorMode, (value) => void (value && setMode(value))}
			>
				<ToggleGroupItem value="base">Plain</ToggleGroupItem>
				<ToggleGroupItem value="accent">Accent</ToggleGroupItem>
				<ToggleGroupItem value="transparent">None</ToggleGroupItem>
				<ToggleGroupItem value="custom">Custom</ToggleGroupItem>
			</ToggleGroup>
			{#if colorMode === 'custom'}
				<ColorSelect
					label="Card colour"
					selected={custom}
					colors={PALETTE}
					onselected={(color) => {
						lastCustom = color.label;
						ed.setCardColor(node, color.label);
					}}
					class="gap-1.5"
				/>
			{/if}
		</div>
	{/if}

	{#if presets.length > 1 && !touch}
		<ToggleGroup
			class="w-fit"
			aria-label="Size"
			bind:value={
				() =>
					presets.find((size) => size.width === cell.width && size.height === cell.height)?.label ??
					'',
				(value) => {
					const size = presets.find((entry) => entry.label === value);
					if (size) ed.resize(node, size.width, size.height);
				}
			}
		>
			{#each presets as size (size.label)}
				<ToggleGroupItem
					value={size.label}
					aria-label={size.label}
					title={size.label}
					class="grid size-8 place-items-center p-0"
				>
					<span
						class="block rounded-[3px] bg-current"
						style:width="{size.w * 5}px"
						style:height="{size.h * 5}px"
					></span>
				</ToggleGroupItem>
			{/each}
		</ToggleGroup>
	{/if}

	{#if !fixed}
		<div class="-mx-1 -mb-1 flex min-h-8 items-center gap-1">
			{#if where && isSection}
				<IconButton
					size="sm"
					label="Move up"
					disabled={ed.content.indexOf(node) <= 0}
					onclick={() => ed.moveSection(node, -1)}
				>
					<Icon img={ArrowUp} size={16} />
				</IconButton>
				<IconButton
					size="sm"
					label="Move down"
					disabled={ed.content.indexOf(node) === ed.content.length - 1}
					onclick={() => ed.moveSection(node, 1)}
				>
					<Icon img={ArrowDown} size={16} />
				</IconButton>
			{/if}
			<IconButton size="sm" label="Delete" class="red ml-auto" onclick={() => ed.remove(node.id)}>
				<Icon img={Trash2} size={16} />
			</IconButton>
		</div>
	{/if}
</div>
