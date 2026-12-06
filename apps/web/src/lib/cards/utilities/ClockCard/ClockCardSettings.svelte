<script lang="ts">
	import type { SettingsComponentProps } from '../../types';
	import { Button, TimezonePicker } from '@atmo-dev/kit';
	import type { ClockCardData } from './index';
	import { SettingsField } from '../../_settings';

	let { item = $bindable() }: SettingsComponentProps = $props();

	let cardData = $derived(item.cardData as ClockCardData);

	function localTimezone() {
		try {
			return Intl.DateTimeFormat().resolvedOptions().timeZone;
		} catch {
			return 'UTC';
		}
	}
</script>

<SettingsField label="Timezone">
	<TimezonePicker
		bind:value={() => cardData.timezone || 'UTC', (value) => (item.cardData.timezone = value)}
	/>
	{#if cardData.timezone !== localTimezone()}
		<Button
			size="sm"
			variant="link"
			class="self-start"
			onclick={() => (item.cardData.timezone = localTimezone())}
		>
			Use my timezone
		</Button>
	{/if}
</SettingsField>
