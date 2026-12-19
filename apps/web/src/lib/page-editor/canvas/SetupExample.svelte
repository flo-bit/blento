<script lang="ts">
	import CardExample from '#lib/page/cards/CardExample.svelte';

	let { kind, row }: { kind: string; row: boolean } = $props();
</script>

<CardExample>
	<div
		class={[
			'flex items-center justify-center gap-3 overflow-hidden',
			row ? 'min-h-20 justify-start px-4 pr-36' : 'size-full px-3 pb-10',
			!row &&
				kind === 'vcard' &&
				'@max-[12rem]/card:flex-col @max-[12rem]/card:gap-1 @max-[12rem]/card:text-center'
		]}
	>
		{#if kind === 'countdown'}
			<div class="flex gap-2 text-center font-semibold tabular-nums">
				{#each [['12', 'days'], ['08', 'hours'], ['45', 'min']] as [value, unit] (unit)}
					<div class="flex flex-col">
						<span class="text-2xl leading-tight">{value}</span><span class="text-xs">{unit}</span>
					</div>
				{/each}
			</div>
		{:else if kind === 'vcard'}
			<span
				class="grid size-10 shrink-0 place-items-center rounded-full bg-current/10 font-semibold @max-[12rem]/card:size-8 @max-[12rem]/card:text-sm"
			>
				AL
			</span>
			<div class="max-w-full min-w-0">
				<div class="truncate font-semibold">Ada Lovelace</div>
				<div class="truncate text-xs">Designer</div>
			</div>
		{:else if kind === 'fluid-text'}
			<span
				class="from-accent-400 via-accent-600 to-accent-300 bg-linear-to-br bg-clip-text text-[min(26cqw,38cqh)] leading-none font-black tracking-tighter text-transparent"
			>
				Hello
			</span>
		{/if}
	</div>
</CardExample>
