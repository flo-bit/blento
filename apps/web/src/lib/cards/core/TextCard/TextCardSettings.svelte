<script lang="ts">
	import type { SettingsComponentProps } from '../../types';
	import Textarea from '#lib/components/ui/Textarea.svelte';
	import { textSizeClasses } from './styles';
	import { SettingsField, SettingsAlignToggle, SettingsTextSize } from '../../_settings';

	let { item = $bindable() }: SettingsComponentProps = $props();
</script>

<div class="flex flex-col gap-4">
	<SettingsField label="Text" description="Markdown works. You can also type on the card.">
		<Textarea rows={4} bind:value={item.cardData.text} placeholder="Write something…" />
	</SettingsField>

	<div class="grid grid-cols-2 gap-3">
		<SettingsField label="Vertical">
			<SettingsAlignToggle
				type="vertical"
				fallback="top"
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
			fallback={0}
			bind:value={item.cardData.textSize}
		/>
	</SettingsField>
</div>
