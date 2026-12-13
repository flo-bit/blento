<script lang="ts" module>
	import type { SectionLook } from '#lib/page/section-look.ts';
	export type Width = SectionLook['width'];
	export const widths = ['narrow', 'normal', 'wide', 'full'] as const;
	export const labels = { narrow: 'Narrow', normal: 'Normal', wide: 'Wide', full: 'Full width' };
</script>

<script lang="ts">
	import { Select } from '@atmo-dev/kit';
	let { width, commit }: { width: Width; commit: (value: Width) => void } = $props();
</script>

<label class="grid gap-1.5 text-[.8125rem]">
	Width
	<Select
		aria-label="Width"
		value={width ?? 'auto'}
		onchange={(event) => commit(widths.find((w) => w === event.currentTarget.value))}
	>
		<option value="auto">Automatic</option>
		{#each widths as option (option)}<option value={option}>{labels[option]}</option>{/each}
	</Select>
</label>
