<script lang="ts">
	import type { WebsiteData } from '#lib/types.ts';
	import { getHideProfileSection, getProfilePosition } from '#lib/helpers/website.ts';
	import SelectTheme from '#lib/components/select-theme/SelectTheme.svelte';
	import { Checkbox, Label, Subheading } from '@atmo-dev/kit';
	import Choices from '#lib/components/ui/Choices.svelte';

	let {
		data = $bindable(),
		colors = true
	}: {
		data: WebsiteData;
		/** False in the page.atmo editor: its colours are part of the look (top bar). */
		colors?: boolean;
	} = $props();

	let hideProfile = $derived(getHideProfileSection(data));
	let profilePosition = $derived(getProfilePosition(data));

	function setProfilePosition(position: 'top' | 'side') {
		data.publication.preferences ??= {};
		data.publication.preferences.profilePosition = position;
		data = { ...data };
	}

	const positionOptions = [
		{ value: 'top' as const, label: 'Top', description: 'Above the cards.' },
		{
			value: 'side' as const,
			label: 'Side',
			description: 'Left of the cards, on wide screens.'
		}
	];
</script>

<Subheading level={3}>Profile</Subheading>

<div class="mt-4 flex items-center gap-2">
	<Checkbox
		id="show-profile"
		checked={!hideProfile}
		onchange={(event: Event) => {
			data.publication.preferences ??= {};
			data.publication.preferences.hideProfileSection = !(event.currentTarget as HTMLInputElement)
				.checked;
			data = { ...data };
		}}
	/>
	<Label for="show-profile">Show your profile on the page</Label>
</div>

{#if !hideProfile}
	<Choices
		class="mt-4"
		label="Profile position"
		options={positionOptions}
		value={profilePosition}
		onchange={setProfilePosition}
	/>
{/if}

{#if colors}
	<hr class="border-base-200 dark:border-base-800 my-8" />

	<Subheading level={3}>Colors</Subheading>

	<div class="mt-4">
		<SelectTheme
			accentColor={data.publication.preferences?.accentColor ?? 'pink'}
			baseColor={data.publication.preferences?.baseColor ?? 'stone'}
			onchanged={(accentColor, baseColor) => {
				data.publication.preferences ??= {};
				data.publication.preferences.accentColor = accentColor;
				data.publication.preferences.baseColor = baseColor;
				data = { ...data };
			}}
		/>
	</div>
{/if}
