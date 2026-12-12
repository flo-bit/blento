<script lang="ts">
	import { Select, Input } from '@atmo-dev/kit';
	import { SettingsToggle } from '#lib/cards/_settings/index.ts';
	import type { SettingsProps } from '../types.ts';
	import { string } from './model.ts';
	let { ed, section, options, kind }: SettingsProps = $props();
	const layouts = $derived(
		kind === 'neighbors'
			? [
					['blog', 'Mini blogroll'],
					['avatars', 'Compact avatars'],
					['scraps', 'Scrapbook'],
					['badges', '88 × 31 buttons']
				]
			: kind === 'guestbook'
				? [
						['notes', 'Notes'],
						['postcards', 'Postcards'],
						['classic', 'Classic']
					]
				: kind === 'now'
					? [
							['list', 'List'],
							['journal', 'Journal']
						]
					: []
	);
</script>

{#if layouts.length}
	<label class="grid gap-1.5 text-sm font-medium">
		Layout
		<Select
			value={string(options.layout) || layouts[0][0]}
			onchange={(e) => ed.setBlock(section, { layout: e.currentTarget.value })}
		>
			{#each layouts as [value, label] (value)}<option {value}>{label}</option>{/each}
		</Select>
	</label>
{/if}
{#if kind === 'neighbors'}<SettingsToggle
		label="Random neighbor link"
		checked={options.random !== false}
		onCheckedChange={(random) => ed.setBlock(section, { random })}
	/>
{:else if kind === 'webring'}<label class="grid gap-1.5 text-sm font-medium">
		Ring name<Input
			value={string(options.title)}
			maxlength={90}
			placeholder="Webring"
			oninput={(e) => ed.setBlock(section, { title: e.currentTarget.value }, 'ring-name')}
		/>
	</label>
{/if}
