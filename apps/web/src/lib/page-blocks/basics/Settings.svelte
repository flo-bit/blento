<script lang="ts">
	import { Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import type { SettingsProps } from '../types.ts';
	import { SettingsToggle } from '#lib/cards/_settings/index.ts';
	let { kind, ed, section, options }: SettingsProps = $props();
</script>

{#if kind === 'divider'}
	<label class="grid gap-1.5 text-sm font-medium">
		Divider style
		<Select
			value={String(options.pattern ?? 'line')}
			onchange={(e) => ed.setBlock(section, { pattern: e.currentTarget.value })}
		>
			<option value="line">Line</option><option value="dots">Dotted</option><option value="stars">
				Stars
			</option><option value="wave">Wave</option><option value="space">Empty space</option>
		</Select>
	</label>
	{#if options.pattern !== 'space'}<SettingsToggle
			label="Use accent color"
			checked={options.accent === true}
			onCheckedChange={(accent) => ed.setBlock(section, { accent })}
		/>{/if}
{:else}
	<ToggleGroup
		aria-label="Quote style"
		class="grid grid-cols-2"
		bind:value={
			() => (options.font === 'serif' ? 'serif' : 'default'),
			(value) => void (value && ed.setBlock(section, { font: value }))
		}
	>
		<ToggleGroupItem value="default">Default</ToggleGroupItem><ToggleGroupItem
			value="serif"
			class="font-serif italic"
		>
			Serif
		</ToggleGroupItem>
	</ToggleGroup>
	<SettingsToggle
		label="Center text"
		checked={options.align !== 'left'}
		onCheckedChange={(center) => ed.setBlock(section, { align: center ? 'center' : 'left' })}
	/>
	<SettingsToggle
		label="Quotation mark"
		checked={options.mark !== false}
		onCheckedChange={(mark) => ed.setBlock(section, { mark })}
	/>
{/if}
