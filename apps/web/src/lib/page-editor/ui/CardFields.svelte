<script lang="ts">
	import { untrack } from 'svelte';
	import { inheritedLook, explicitLook } from '#lib/page/look.ts';
	import { Button, Input } from '@atmo-dev/kit';
	import { musicCard } from '../music-link.ts';
	import VideoPicker from './VideoPicker.svelte';
	import GrainSource from './GrainSource.svelte';
	import MapPicker from './MapPicker.svelte';
	import EventForm from './EventForm.svelte';
	import { storedSnapshot } from '../map-snapshot.svelte.ts';
	import LiveAccount from './LiveAccount.svelte';
	import SourceSettings from '#lib/cards/_settings/SourceSettings.svelte';
	import { SettingsField, SettingsToggle } from '#lib/cards/_settings/index.ts';
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Item } from '#lib/types.ts';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		node,
		primary = false,
		onpreview,
		onclose = () => (ed.settingsOpen = false)
	}: {
		ed: EditorState;
		node: PageNode;
		primary?: boolean;
		onpreview?: (value: Record<string, unknown> | undefined, commit?: () => void) => void;
		onclose?: () => void;
	} = $props();
	const original = untrack(() => node);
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
			cardData: {
				...structuredClone(ed.settingsOf(node)),
				...(type?.cardType === 'mapLocation' && {
					snapshotKey: storedSnapshot(node, ed.pageTasks)?.key,
					look: explicitLook(node.style),
					defaultLook: inheritedLook(
						type.cardType,
						{
							page: ed.page.value.theme,
							site: ed.doc.site.value.theme
						},
						undefined,
						node.style
					)
				})
			},
			color: node.style?.surface ?? type?.defaultColor ?? 'base'
		}))
	);
	let error = $state('');
	let changeVideo = $state(false);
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

{#if type && musicCard(type.cardType)}
	<form
		class="grid gap-3"
		novalidate
		onsubmit={(event) => {
			event.preventDefault();
			error =
				ed.changeMusic(original, String(new FormData(event.currentTarget).get('music') ?? '')) ??
				'';
			if (!error) onclose();
		}}
	>
		<SettingsField label="Song, album or playlist link">
			<Input
				type="url"
				name="music"
				aria-label="Song, album or playlist link"
				value={String(item.cardData.href ?? '')}
				spellcheck={false}
				autocomplete="off"
				oninput={() => (error = '')}
			/>
		</SettingsField>
		<div class="flex justify-end gap-2">
			<Button type="button" variant="ghost" onclick={onclose}>Cancel</Button>
			<Button type="submit">Save</Button>
		</div>
	</form>
{:else if type?.cardType === 'event' && item.cardData.event}
	<EventForm
		initial={item.cardData.event}
		hasCover={!!(item.cardData.cover || item.cardData.pendingCover)}
		existingPreview={item.cardData.pendingCover}
		cancel={onclose}
		save={(settings) => {
			error = ed.editCard(original, settings) ?? '';
			if (!error) onclose();
		}}
	/>
{:else if type?.cardType === 'mapLocation'}
	<MapPicker
		initial={item.cardData}
		{onpreview}
		cancel={() => {
			onpreview?.(undefined);
			onclose();
		}}
		save={(value) => {
			onpreview?.(undefined);
			if (ed.find(original.id)?.node !== original || ed.preview) {
				ed.say('This map changed. Choose it again.');
				onclose();
				return;
			}
			error = ed.editCard(original, { ...ed.settingsOf(original), ...value }) ?? '';
			if (!error) onclose();
		}}
	/>
{:else if type?.cardType === 'pinnedPost'}
	<LiveAccount
		did={typeof item.cardData.did === 'string' ? item.cardData.did : undefined}
		owner="My account"
		ownerDid={ed.publications ? ed.did : undefined}
		onchoose={(did) => {
			error = ed.editCard(node, did && did !== ed.did ? { did } : {}) ?? '';
			if (!error) onclose();
		}}
	/>
{:else if type?.cardType === 'grain-gallery'}
	<GrainSource {ed} {node} {onclose} />
{:else if primary && (changeVideo || type?.cardType === 'youtubeVideo' || type?.cardType === 'video')}
	<VideoPicker {ed} {node} {onclose} />
{:else if primary && (type?.cardType === 'rssFeed' || (!definition?.settingsComponent && definition?.onUrlHandler))}
	<SourceSettings bind:item {onclose} />
{:else if type?.cardType === 'rssFeed'}
	<SettingsField label="Title">
		<Input
			value={item.cardData.title ?? ''}
			oninput={(event) => (item.cardData.title = event.currentTarget.value)}
			placeholder="My blog"
		/>
	</SettingsField>
	<SettingsField label="Items to show">
		<Input
			type="number"
			min="1"
			max="50"
			step="1"
			value={item.cardData.itemCount ?? 5}
			onchange={(event) => {
				const field = event.currentTarget;
				if (field.validity.valid && Number.isInteger(field.valueAsNumber))
					item.cardData.itemCount = field.valueAsNumber;
				else field.value = String(item.cardData.itemCount ?? 5);
			}}
		/>
	</SettingsField>
	<SettingsToggle
		checked={item.cardData.showDescription !== false}
		onCheckedChange={(value) => (item.cardData.showDescription = value)}
		label="Show descriptions"
	/>
{:else if definition?.settingsComponent}
	<definition.settingsComponent bind:item {onclose} />
{/if}
{#if primary && !changeVideo && type?.cardType === 'blueskyPost'}<Button
		variant="secondary"
		onclick={() => (changeVideo = true)}
	>
		Change video
	</Button>{/if}
{#if error}<p role="alert" class="text-sm text-red-600 dark:text-red-400">{error}</p>{/if}
