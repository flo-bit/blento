<script lang="ts">
	// The same little layouts appear in the browser and the page outline.
	let { kind }: { kind: string } = $props();
	const accent = 'var(--color-accent-500)';
</script>

{#snippet tile(x: number, y: number, w: number, h: number, primary = false)}
	<rect
		{x}
		{y}
		width={w}
		height={h}
		rx={Math.min(5, h / 2)}
		fill={primary ? accent : 'currentColor'}
		opacity={primary ? 1 : 0.14}
	/>
{/snippet}
{#snippet photo(x: number, y: number, w: number, h: number)}
	<svg
		{x}
		{y}
		width={w}
		height={h}
		viewBox="0 0 64 54"
		preserveAspectRatio="none"
		class="overflow-hidden rounded-[4px]"
	>
		<rect width="64" height="54" fill={accent} opacity=".26" />
		<circle cx="46" cy="14" r="7" fill="white" />
		<path d="M0 39Q13 16 33 33T64 30V54H0Z" fill={accent} />
		<path d="M0 52Q26 47 40 36T64 29V54H0Z" opacity=".22" fill="currentColor" />
	</svg>
{/snippet}
{#snippet lines(x: number, y: number, w: number)}
	{#each [1, 0.93, 0.64] as fraction, i (i)}{@render tile(x, y + i * 7, w * fraction, 3)}{/each}
{/snippet}
<svg
	viewBox="0 0 144 80"
	aria-hidden="true"
	class="block w-full overflow-hidden"
	fill="currentColor"
>
	{#if kind === 'grid'}
		{@render tile(13, 10, 57, 28, true)}{@render tile(74, 10, 27, 28)}{@render tile(
			105,
			10,
			26,
			60
		)}
		{@render tile(13, 42, 27, 28)}{@render tile(44, 42, 26, 28)}{@render tile(74, 42, 27, 28, true)}
	{:else if kind === 'links' || kind === 'accordion'}
		{#each [0, 1, 2] as i (i)}{@render tile(22, 12 + i * 20, 100, 16, kind === 'links' && i === 0)}
			<rect x="31" y={18 + i * 20} width={32 + i * 8} height="4" rx="2" opacity=".48" />
			<path
				d={kind === 'accordion'
					? `M106 ${18 + i * 20}l3 3 3-3`
					: `M106 ${23 + i * 20}l6 -6m-5 0h5v5`}
				fill="none"
				stroke="currentColor"
				opacity=".6"
				stroke-width="1.6"
			/>
		{/each}
	{:else if kind === 'hero'}
		{@render photo(9, 8, 126, 64)}<rect x="22" y="23" width="64" height="9" rx="3" /><rect
			x="22"
			y="37"
			width="45"
			height="5"
			rx="2"
			opacity=".65"
		/><rect x="22" y="51" width="31" height="11" fill="white" rx="5" />
	{:else if kind === 'gallery'}
		{@render photo(10, 9, 38, 38)}{@render photo(10, 51, 38, 20)}{@render photo(
			52,
			9,
			39,
			62
		)}{@render photo(95, 9, 39, 25)}{@render photo(95, 38, 39, 33)}
	{:else if kind === 'carousel'}
		<g
			class="motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover/sample:-translate-x-5"
		>
			{#each [0, 1, 2] as i (i)}{@render photo(14 + 58 * i, 12, 53, 41)}{@render tile(
					14 + 58 * i,
					58,
					39,
					5
				)}{/each}
		</g>
	{:else if kind === 'split' || kind === 'zine'}
		{#if kind === 'zine'}{@render tile(10, 6, 60, 68)}{@render tile(74, 6, 60, 68)}{/if}
		{@render photo(16, 14, 49, 52)}{@render tile(81, 19, 40, 7, true)}{@render lines(
			81,
			32,
			43
		)}{@render tile(81, 55, 26, 7, true)}
	{:else if kind === 'divider'}
		{@render tile(14, 39, 45, 2)}{@render tile(85, 39, 45, 2)}<path
			d="M72 28Q73 39 83 40Q73 41 72 52Q71 41 61 40Q71 39 72 28"
			fill={accent}
		/>
	{:else if kind === 'quote'}
		<text x="72" y="49" font-size="50" text-anchor="middle" font-family="serif" fill={accent}>
			“
		</text>
		{@render tile(27, 37, 90, 6)}{@render tile(41, 47, 62, 6)}{@render tile(55, 61, 34, 3, true)}
	{:else if kind === 'collage' || kind === 'stickers'}
		<g transform="rotate(-12 48 40)">{@render photo(23, 13, 51, 49)}</g>
		<g transform="rotate(12 95 40)">
			{@render tile(66, 21, 51, 43, true)}<path
				d="M80 42q12 18 23 0M86 34v3m11 -3v3"
				stroke="white"
				stroke-width="3"
				stroke-linecap="round"
				fill="none"
			/>
		</g>
		<path d="M108 5l4 11 11 3-11 4-4 11-4-11-11-4 11-3Z" />
	{:else if kind === 'neighbors' || kind === 'webring' || kind === 'now'}
		{#each [0, 1, 2] as i (i)}<circle
				cx={36 + i * 36}
				cy="34"
				r="16"
				fill={i === 1 ? accent : 'currentColor'}
				opacity={i === 1 ? 1 : 0.18}
			/><path
				d={`M${30 + i * 36} 35q6 8 12 0m-9 -6v1m6 -1v1`}
				stroke="currentColor"
				fill="none"
				stroke-width="1.8"
				stroke-linecap="round"
			/>{@render tile(25 + i * 36, 55, 22, 4)}{/each}
	{:else if kind === 'marquee' || kind === 'buttons'}
		<g
			class="motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover/sample:-translate-x-4"
		>
			{#each [0, 1, 2, 3, 4, 5] as i (i)}{@render tile(
					6 + (i % 3) * 49,
					kind === 'marquee' ? 30 : 19 + Math.floor(i / 3) * 22,
					44,
					18,
					i % 2 === 0
				)}{/each}
		</g>
	{:else if kind === 'text'}
		{@render tile(24, 12, 57, 8, true)}{@render lines(24, 26, 94)}{@render lines(24, 49, 87)}
	{:else}
		{#if kind === 'timeline'}{@render tile(29, 12, 2, 56)}{/if}
		{#each [0, 1, 2] as i (i)}{@render tile(
				23,
				12 + i * 21,
				14,
				14,
				i === 0 || kind === 'timeline'
			)}{@render tile(45, 13 + i * 21, 48 + i * 6, 5)}{@render tile(45, 21 + i * 21, 73, 3)}{/each}
	{/if}
</svg>
