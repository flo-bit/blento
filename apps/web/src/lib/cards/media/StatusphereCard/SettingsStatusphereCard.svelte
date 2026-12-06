<script lang="ts">
	import type { SettingsComponentProps } from '../../types';
	import { SettingsField, SettingsSegmented } from '../../_settings';

	let { item = $bindable() }: SettingsComponentProps = $props();

	const modeOptions = [
		{ value: 'emoji', label: 'Emoji' },
		{ value: 'statusphere', label: 'Statusphere' }
	];
</script>

<SettingsField label="Shows" description="One emoji you pick, or your current Statusphere status.">
	<SettingsSegmented
		options={modeOptions}
		bind:value={() => item.cardData.mode ?? 'emoji', (value) => (item.cardData.mode = value)}
	/>
</SettingsField>
