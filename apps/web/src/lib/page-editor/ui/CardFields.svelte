<script lang="ts">
	import { untrack } from 'svelte';
	import { Input } from '@atmo-dev/kit';
	import SourceSettings from '#lib/cards/_settings/SourceSettings.svelte';
	import {
		SettingsField,
		SettingsImagePicker,
		SettingsToggle
	} from '#lib/cards/_settings/index.ts';
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Item } from '#lib/types.ts';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		node,
		inline = false
	}: { ed: EditorState; node: PageNode; inline?: boolean } = $props();
	const type = $derived(ed.typeOf(node));
	const definition = $derived(type && CardDefinitionsByType[type.cardType]);
	// Components that edit a legacy Item get an isolated copy. Apply only their changed
	// fields, never overwrite a title or a label that was edited on the page meanwhile.
	let item = $state<Item>(
		untrack(() => ({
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
			color: node.style?.surface ?? type?.defaultColor ?? 'base'
		}))
	);
	let error = $state('');
	let written = untrack(() => JSON.stringify(item.cardData));
	$effect(() => {
		const next = JSON.stringify(item.cardData);
		untrack(() => {
			if (next === written || type?.level !== 'content') return;
			const before = JSON.parse(written);
			const data = $state.snapshot(item.cardData) as Record<string, unknown>;
			const merged = { ...ed.settingsOf(node) };
			for (const key of new Set([...Object.keys(before), ...Object.keys(data)])) {
				if (JSON.stringify(before[key]) === JSON.stringify(data[key])) continue;
				const value = data[key];
				const local = value as { objectUrl?: string; blob?: Blob } | undefined;
				merged[key] = local?.blob && local.objectUrl ? local.objectUrl : value;
			}
			const message = ed.editCard(node, merged);
			error = message ?? '';
			if (!message) written = next;
		});
	});
</script>

{#if type?.cardType === 'link'}
	{#each ['favicon', 'image'] as key (key)}
		<SettingsField label={key === 'favicon' ? 'Icon' : 'Preview image'}>
			<SettingsImagePicker
				bind:dict={item.cardData}
				{key}
				layout="compact"
				thumbClass={key === 'favicon' ? 'size-10' : 'h-10 w-16'}
				rounded="rounded-lg"
				removable
				changeLabel="Change"
				emptyLabel={key === 'favicon' ? 'Add icon' : 'Add image'}
			/>
		</SettingsField>
	{/each}
	<SettingsToggle
		checked={Boolean(item.cardData.showBackgroundImage)}
		onCheckedChange={(value) => (item.cardData.showBackgroundImage = value)}
		label="Fill the card with the preview image"
	/>
{:else if type?.cardType === 'youtubeVideo' || (inline && type?.cardType === 'rssFeed')}
	<SourceSettings bind:item onclose={() => (ed.settingsOpen = false)} />
{:else if type?.cardType === 'rssFeed'}
	<SettingsField label="Title">
		<Input bind:value={item.cardData.title} placeholder="My blog" />
	</SettingsField>
	<SettingsField label="Items to show">
		<Input type="number" min="1" max="50" step="1" bind:value={item.cardData.itemCount} />
	</SettingsField>
	<SettingsToggle
		checked={item.cardData.showDescription !== false}
		onCheckedChange={(value) => (item.cardData.showDescription = value)}
		label="Show descriptions"
	/>
{:else if definition?.settingsComponent}
	<definition.settingsComponent bind:item onclose={() => (ed.settingsOpen = false)} />
{/if}
{#if error}<p role="alert" class="text-sm text-red-600 dark:text-red-400">{error}</p>{/if}
