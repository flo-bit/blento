<script lang="ts">
	import { Select } from '@atmo-dev/kit';
	import type { SettingsProps } from '../types.ts';
	import { paper } from './scene.ts';
	let { ed, section, options, kind }: SettingsProps = $props();
	const stock = $derived(paper(options, kind === 'zine'));
</script>

<label class="grid gap-1.5 text-sm font-medium">
	{kind === 'zine' ? 'Page ratio' : 'Canvas ratio'}
	<Select
		value={stock.name}
		onchange={(e) => ed.setBlock(section, { ratio: e.currentTarget.value })}
	>
		<option value="landscape">Landscape · 4:3</option><option value="portrait">
			Portrait · 3:4
		</option><option value="square">Square · 1:1</option><option value="wide">Wide · 16:9</option>
	</Select>
</label>
<div class="flex flex-wrap items-center gap-2 text-sm font-medium">
	Paper
	{#each ['#fcf7ed', '#ffffff', '#252529', '#f9b9cf', '#b0ceff', ...(kind === 'zine' ? [] : ['clear'])] as tone (tone)}
		<button
			class="size-6 rounded-full border border-zinc-500/30 aria-pressed:ring-2 aria-pressed:ring-current aria-pressed:ring-offset-1"
			style:background={tone === 'clear'
				? 'linear-gradient(135deg,white 45%,#999 46% 54%,white 55%)'
				: tone}
			aria-label={tone === 'clear' ? 'Transparent' : tone}
			aria-pressed={(tone === 'clear' ? 'transparent' : tone) === stock.background}
			onclick={() => ed.setBlock(section, { paper: tone })}
		></button>
	{/each}
	<input
		type="color"
		class="size-7"
		aria-label="Custom paper color"
		value={stock.background === 'transparent' ? '#ffffff' : stock.background}
		oninput={(e) => ed.setBlock(section, { paper: e.currentTarget.value }, 'paper')}
	/>
</div>
