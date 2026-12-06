<script lang="ts">
	import type { SettingsComponentProps } from '../../types';
	import Textarea from '#lib/components/ui/Textarea.svelte';
	import { SettingsField, SettingsImagePicker, SettingsLinkField } from '../../_settings';

	let { item = $bindable() }: SettingsComponentProps = $props();
</script>

<div class="flex flex-col gap-4">
	<SettingsImagePicker bind:dict={item.cardData} key="image" layout="button" />

	<SettingsField label="Alt text" description="Describes the image for people who cannot see it.">
		<Textarea rows={3} bind:value={item.cardData.alt} placeholder="Describe the image" />
	</SettingsField>

	<SettingsLinkField bind:dict={item.cardData} hrefKey="href" toggleLabel="Open a link on click" />
</div>
