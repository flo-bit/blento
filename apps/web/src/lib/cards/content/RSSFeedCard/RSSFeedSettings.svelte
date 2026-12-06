<script lang="ts">
	import type { SettingsComponentProps } from '../../types';
	import Input from '#lib/components/ui/Input.svelte';
	import SourceSettings from '../../_settings/SourceSettings.svelte';
	import SettingsSection from '../../_settings/SettingsSection.svelte';
	import SettingsField from '../../_settings/SettingsField.svelte';
	import SettingsToggle from '../../_settings/SettingsToggle.svelte';

	let { item = $bindable(), onclose }: SettingsComponentProps = $props();

	// Ensure defaults
	item.cardData = item.cardData ?? {};
	item.cardData.title ??= '';
	item.cardData.itemCount ??= 5;
	item.cardData.showDescription ??= true;
</script>

<div class="flex flex-col gap-6">
	<SourceSettings bind:item {onclose} />

	<SettingsSection title="Display">
		<SettingsField label="Title" description="Optional title shown above the feed.">
			<Input bind:value={item.cardData.title} placeholder="My blog" />
		</SettingsField>

		<SettingsField label="Items to show" description="Number of feed items to display.">
			<Input type="number" bind:value={item.cardData.itemCount} min="1" max="50" />
		</SettingsField>

		<SettingsToggle
			checked={Boolean(item.cardData.showDescription)}
			onCheckedChange={(value) => (item.cardData.showDescription = value)}
			label="Show descriptions"
		/>
	</SettingsSection>
</div>
