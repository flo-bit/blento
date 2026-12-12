<script lang="ts">
	import { Select } from '@atmo-dev/kit';
	import type { SectionLook } from '#lib/page/section-look.ts';
	let { look, change }: { look: SectionLook; change: (patch: SectionLook) => void } = $props();
	const choices = $derived(
		[...new Set([-16, -8, 0, 16, 32, 64, 96, 160, look.gapBefore ?? 0])].sort((a, b) => a - b)
	);
</script>

<label class="grid gap-1.5 text-[.8125rem]">
	Gap above
	<Select
		aria-label="Gap above"
		value={String(look.gapBefore ?? 'auto')}
		onchange={(e) =>
			change({ gapBefore: choices.find((v) => String(v) === e.currentTarget.value) })}
	>
		<option value="auto">Automatic</option>
		{#each choices as gap (gap)}
			<option value={String(gap)}>
				{gap < 0 ? `Overlap ${-gap} px` : gap === 0 ? 'None' : `${gap} px`}
			</option>
		{/each}
	</Select>
</label>
