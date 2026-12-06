<script lang="ts">
	import type { SettingsComponentProps } from '../../types';
	import { validateLink } from '#lib/helpers/links.ts';
	import { Button, Icon } from '@atmo-dev/kit';
	import RefreshCw from '@sketchyicons/svelte/icons/refresh-cw';
	import Input from '#lib/components/ui/Input.svelte';
	import { toast } from '#lib/components/ui/toast.ts';
	import { SettingsField, SettingsToggle, SettingsImagePicker } from '../../_settings';

	let { item = $bindable() }: SettingsComponentProps = $props();

	function stripProtocol(url: string) {
		return url.replace(/^https?:\/\//, '');
	}

	let urlInput = $state(stripProtocol(item.cardData.href ?? ''));

	function applyUrl() {
		const trimmed = urlInput.trim();
		if (!trimmed) {
			item.cardData.href = '';
			item.cardData.domain = '';
			return;
		}
		const link = validateLink(trimmed);
		if (!link) {
			toast.error('Invalid link');
			return;
		}
		urlInput = stripProtocol(link);
		// Only a new link loads its title and images again: an unchanged one keeps its edits.
		if (link === item.cardData.href) return;
		item.cardData.href = link;
		item.cardData.domain = new URL(link).hostname;
		item.cardData.hasFetched = false;
	}

	function refetch() {
		if (!item.cardData.href) return;
		item.cardData.hasFetched = false;
	}
</script>

<div class="flex flex-col gap-4">
	<SettingsField label="URL">
		<Input
			type="url"
			spellcheck={false}
			bind:value={urlInput}
			placeholder="example.com"
			onblur={applyUrl}
			onkeydown={(event) => {
				if (event.code === 'Enter') {
					event.preventDefault();
					applyUrl();
				}
			}}
		/>
	</SettingsField>

	<SettingsField label="Title">
		<Input bind:value={item.cardData.title} placeholder="Link title" />
	</SettingsField>

	<SettingsField label="Icon">
		<SettingsImagePicker
			bind:dict={item.cardData}
			key="favicon"
			layout="compact"
			thumbClass="size-10"
			rounded="rounded-lg"
			removable
			changeLabel="Change"
			emptyLabel="Add icon"
		/>
	</SettingsField>

	<SettingsField label="Preview image">
		<SettingsImagePicker
			bind:dict={item.cardData}
			key="image"
			layout="compact"
			thumbClass="h-10 w-16"
			rounded="rounded-lg"
			removable
			changeLabel="Change"
			emptyLabel="Add image"
		/>
	</SettingsField>

	<SettingsToggle
		checked={Boolean(item.cardData.showBackgroundImage)}
		onCheckedChange={(value) => (item.cardData.showBackgroundImage = value)}
		label="Fill the card with the preview image"
	/>

	<Button
		variant="secondary"
		size="sm"
		class="self-start"
		disabled={!item.cardData.href}
		onclick={refetch}
	>
		<Icon img={RefreshCw} size={15} />
		Load title and images again
	</Button>
</div>
