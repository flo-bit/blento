<script lang="ts">
	import { Checkbox, Label, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import Position from '#lib/page-editor/ui/Position.svelte';
	import type { SettingsProps } from '../types.ts';
	let { ed, section, options }: SettingsProps = $props();
</script>

<Position
	grid={false}
	align={options.align === 'start' ? 'start' : options.align === 'end' ? 'end' : 'center'}
	vertical="center"
	onchange={(align) => ed.setBlock(section, { align })}
/>
<ToggleGroup
	aria-label="Sticker size"
	bind:value={
		() => (options.size === 'small' || options.size === 'large' ? options.size : 'medium'),
		(v) => void (v && ed.setBlock(section, { size: v }))
	}
>
	<ToggleGroupItem value="small">Small</ToggleGroupItem><ToggleGroupItem value="medium">
		Medium
	</ToggleGroupItem><ToggleGroupItem value="large">Large</ToggleGroupItem>
</ToggleGroup>
<Label>
	<Checkbox
		checked={options.tilt !== false}
		onchange={(e) => ed.setBlock(section, { tilt: e.currentTarget.checked })}
	/>Tilt stickers
</Label>
<Label>
	<Checkbox
		checked={options.outline !== false}
		onchange={(e) => ed.setBlock(section, { outline: e.currentTarget.checked })}
	/>White outline
</Label>
