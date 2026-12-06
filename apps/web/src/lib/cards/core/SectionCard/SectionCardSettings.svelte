<script lang="ts">
	import type { SettingsComponentProps } from '../../types';
	import Input from '#lib/components/ui/Input.svelte';
	import { textSizeClasses } from './styles';
	import { SettingsField, SettingsAlignToggle, SettingsTextSize } from '../../_settings';

	let { item = $bindable() }: SettingsComponentProps = $props();
</script>

<div class="flex flex-col gap-4">
	<SettingsField label="Heading">
		<Input bind:value={item.cardData.text} placeholder="Heading text" />
	</SettingsField>

	<div class="grid grid-cols-2 gap-3">
		<SettingsField label="Vertical">
			<SettingsAlignToggle
				type="vertical"
				fallback="center"
				bind:value={item.cardData.verticalAlign}
			/>
		</SettingsField>
		<SettingsField label="Horizontal">
			<SettingsAlignToggle type="horizontal" fallback="left" bind:value={item.cardData.textAlign} />
		</SettingsField>
	</div>

	<SettingsField label="Text size">
		<SettingsTextSize
			min={0}
			max={textSizeClasses.length - 1}
			fallback={1}
			bind:value={item.cardData.textSize}
		/>
	</SettingsField>
</div>
