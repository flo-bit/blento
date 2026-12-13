<script lang="ts">
	import { SettingsAlignToggle } from '#lib/cards/_settings/index.ts';
	import type { SocialGroup } from '../../page/social.ts';
	type X = SocialGroup['align'];
	type Y = SocialGroup['verticalAlign'];
	let {
		grid,
		align,
		vertical,
		onchange
	}: { grid: boolean; align: X; vertical: Y; onchange: (align: X, vertical: Y) => void } = $props();
</script>

<div class="flex min-w-0 items-center gap-1">
	<SettingsAlignToggle
		type="horizontal"
		bind:value={
			() => (align === 'start' ? 'left' : align === 'end' ? 'right' : 'center'),
			(value) =>
				onchange(value === 'left' ? 'start' : value === 'right' ? 'end' : 'center', vertical)
		}
	/>
	{#if grid}<SettingsAlignToggle
			type="vertical"
			bind:value={
				() => vertical,
				(value) => onchange(align, value === 'top' || value === 'bottom' ? value : 'center')
			}
		/>{/if}
</div>
