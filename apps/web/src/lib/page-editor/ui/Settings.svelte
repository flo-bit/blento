<script lang="ts">
	// The settings of one element or section: what is not text on the page. An element's own
	// settings are Blento's settings component for its card type, on an `Item` that is written back
	// into the node through the core (`editCard`, a difference write: fields it does not know stay).
	// Then the colour and Delete. Sections: their layout, list source, width, order.
	import { untrack } from 'svelte';
	import { Icon, IconButton, Label, Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { ArrowDown, ArrowUp, Trash2 } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { COUNTS, readList, type Source } from '@atmo-dev/kit/page-editor/core';
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import type { Item } from '#lib/types.ts';
	import { kindOf } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let {
		ed,
		node,
		fixed = false
	}: {
		ed: EditorState;
		node: PageNode;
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
	let list = $derived(kind === 'list' ? readList(node as never) : undefined);

	// The element's settings as Blento's settings components edit them.
	// svelte-ignore state_referenced_locally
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
			<ToggleGroup
				class="w-fit"
				aria-label="Layout"
				value={kind}
				onValueChange={(value) =>
					value && value !== kind && ed.setLayout(node, value as 'grid' | 'links')}
			>
				<ToggleGroupItem value="grid">Grid</ToggleGroupItem>
				<ToggleGroupItem value="links">List</ToggleGroupItem>
			</ToggleGroup>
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
				value={node.style?.width === 'narrow' ? 'narrow' : 'wide'}
				onValueChange={(value) =>
					value && ed.setWidth(node, value === 'narrow' ? 'narrow' : 'normal')}
			>
				<ToggleGroupItem value="narrow">Narrow</ToggleGroupItem>
				<ToggleGroupItem value="wide">Wide</ToggleGroupItem>
			</ToggleGroup>
		{:else if kind !== 'profile'}
			<p class="text-base-600 dark:text-base-400 text-[.8125rem]">
				Made in another app. It stays as it is.
			</p>
		{/if}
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

	{#if !isSection && type && definition?.allowSetColor !== false}
		<ToggleGroup
			class="w-fit"
			aria-label="Colour"
			value={surface === 'accent' || surface === 'transparent' ? surface : 'base'}
			onValueChange={(value) =>
				value && ed.setSurface(node, value as 'base' | 'accent' | 'transparent')}
		>
			<ToggleGroupItem value="base">Plain</ToggleGroupItem>
			<ToggleGroupItem value="accent">Accent</ToggleGroupItem>
			<ToggleGroupItem value="transparent">None</ToggleGroupItem>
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
