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
	{#if kind === 'profile'}
		<circle cx="35" cy="39" r="19" fill={accent} />
		<circle cx="35" cy="34" r="6" fill="white" />
		<path d="M24 50a11 9 0 0 1 22 0" fill="white" />
		{@render tile(64, 21, 49, 7, true)}{@render lines(64, 36, 64)}
	{:else if kind === 'header'}
		{@render tile(14, 15, 32, 7, true)}{@render tile(64, 16, 18, 5)}{@render tile(
			88,
			16,
			18,
			5
		)}{@render tile(112, 16, 18, 5)}
		{@render tile(14, 31, 116, 35)}
	{:else if kind === 'grid'}
		{@render tile(13, 10, 57, 28, true)}{@render tile(74, 10, 27, 28)}{@render tile(
			105,
			10,
			26,
			60
		)}
		{@render tile(13, 42, 27, 28)}{@render tile(44, 42, 26, 28)}{@render tile(74, 42, 27, 28, true)}
	{:else if kind === 'canvas'}
		<g transform="rotate(-6 40 34)">{@render tile(22, 16, 36, 30, true)}</g>
		<g transform="rotate(5 92 26)">{@render tile(76, 12, 32, 26)}</g>
		<g transform="rotate(3 78 58)">{@render tile(64, 46, 30, 22)}</g>
		<path
			d="M24 62q14-10 26-2t24-4M104 46q8 6 14 18"
			stroke="currentColor"
			stroke-width="2.5"
			stroke-linecap="round"
			fill="none"
			opacity=".6"
		/>
	{:else if kind === 'accordion'}
		{@render tile(19, 11, 106, 36)}
		{@render tile(27, 18, 52, 5, true)}{@render tile(27, 29, 76, 3)}{@render tile(27, 36, 57, 3)}
		{@render tile(19, 52, 106, 17)}{@render tile(27, 58, 66, 5)}
		<path d="M107 23l4-4 4 4m-8 35 4 4 4-4" stroke="currentColor" stroke-width="2" fill="none" />
	{:else if kind === 'links'}
		{#each [0, 1, 2] as i (i)}{@render tile(22, 12 + i * 20, 100, 16, i === 0)}
			<rect x="31" y={18 + i * 20} width={32 + i * 8} height="4" rx="2" opacity=".48" />
			<path
				d={`M106 ${23 + i * 20}l6 -6m-5 0h5v5`}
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
	{:else if kind === 'Grid'}
		{#each [0, 1, 2, 3, 4, 5] as i (i)}{@render tile(
				13 + (i % 3) * 41,
				6 + Math.floor(i / 3) * 36,
				36,
				32,
				i === 0 || i === 4
			)}{/each}
	{:else if kind === 'Justified'}
		{@render tile(10, 8, 36, 30, true)}{@render tile(50, 8, 84, 30)}{@render tile(
			10,
			42,
			74,
			30
		)}{@render tile(88, 42, 46, 30, true)}
	{:else if kind === 'Filmstrip'}
		{@render tile(-8, 14, 28, 52)}{@render tile(25, 14, 66, 52, true)}{@render tile(
			96,
			14,
			33,
			52
		)}{@render tile(134, 14, 28, 52)}
	{:else if kind === 'Slideshow'}
		{@render tile(15, 6, 114, 56, true)}
		{#each [0, 1, 2] as i (i)}{@render tile(58 + i * 11, 68, 6, 6, i === 0)}{/each}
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
	{:else if kind === 'zine'}
		<path d="M54 12h43v55H54z" opacity=".14" />
		<rect x="49" y="8" width="43" height="55" rx="2" fill={accent} />
		<path d="M56 18h29m-29 6h19" stroke="white" stroke-width="4" />
		<path d="M74 29l4 10 11 1-9 7 3 11-9-6-10 6 3-11-9-7 11-1z" fill="white" />
		<path d="M34 33l-6 6 6 6m76-12 6 6-6 6" stroke="currentColor" stroke-width="2.5" fill="none" />
	{:else if kind === 'card'}
		{@render photo(14, 12, 116, 56)}
	{:else if kind === 'split'}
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
	{:else if kind === 'stickers'}
		<g stroke="white" stroke-width="3" stroke-linejoin="round">
			<path d="M40 11l6 12 14-1-10 11 5 13-14-6-11 9 1-15-12-7 14-3z" fill={accent} />
			<circle cx="99" cy="42" r="23" fill={accent} />
			<path d="M89 47q12 11 21-4m-17-7 1 4m9-6 1 4" fill="none" stroke-linecap="round" />
			<path d="M60 70Q35 51 49 45q7-3 11 4 7-7 13-1 7 9-13 22Z" fill="currentColor" />
		</g>
	{:else if kind === 'collage'}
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
	{:else if kind === 'neighbors'}
		{#each [0, 1, 2] as i (i)}
			<g transform={`translate(0 ${i * 22})`}>
				<circle
					cx="31"
					cy="18"
					r="9"
					fill={i === 1 ? 'currentColor' : accent}
					opacity={i === 1 ? 0.4 : 1}
				/>
				<path
					d="M27 19q4 5 8 0m-6-4v1m4-1v1"
					stroke="white"
					stroke-width="1.6"
					fill="none"
					stroke-linecap="round"
				/>
				<rect x="47" y="12" width={i === 1 ? 52 : 38} height="5" rx="2" opacity=".55" />
				{@render tile(47, 21, 62 - i * 6, 3)}
				<path d="M114 21l7-7m-6 0h6v6" fill="none" stroke="currentColor" stroke-width="1.8" />
			</g>
		{/each}
	{:else if kind === 'webring'}
		<g fill="none" stroke={accent} stroke-width="2.5">
			<circle cx="72" cy="39" r="21" />
			<ellipse cx="72" cy="39" rx="9" ry="21" />
			<path d="M51 39h42M55 27q17 6 34 0M55 51q17-6 34 0" />
			<path
				d="M38 39H17m8-8-8 8 8 8m81-8h21m-8-8 8 8-8 8"
				stroke="currentColor"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</g>
	{:else if kind === 'now'}
		<circle cx="39" cy="39" r="20" fill={accent} />
		<path d="M39 26v14l9 5" fill="none" stroke="white" stroke-width="3.5" stroke-linecap="round" />
		{@render tile(69, 23, 36, 6, true)}{@render lines(69, 37, 56)}
	{:else if kind === 'guestbook'}
		<path d="M26 10h64q8 0 8 8v9q0 8-8 8H40L26 45V35q-8 0-8-8v-9q0-8 8-8" fill={accent} />
		<path d="M28 19h50m-50 7h32" stroke="white" stroke-width="3" stroke-linecap="round" />
		<path d="M56 41h62q8 0 8 8v8q0 8-8 8v9l-13-9H56q-8 0-8-8v-8q0-8 8-8" opacity=".15" />
		<circle cx="76" cy="53" r="3" /><circle cx="87" cy="53" r="3" /><circle cx="98" cy="53" r="3" />
	{:else if kind === 'buttons'}
		{#each [0, 1, 2, 3] as i (i)}
			<g transform={`translate(${16 + (i % 2) * 58} ${18 + Math.floor(i / 2) * 24})`}>
				<rect width="54" height="19" rx="1" fill={i === 0 || i === 3 ? accent : '#52525b'} />
				<path d="M2 17V2h50" fill="none" stroke="white" opacity=".7" />
				<path d="M3 17h49V3" fill="none" stroke="black" opacity=".5" />
				<text
					x="27"
					y="13"
					font-family="monospace"
					font-weight="bold"
					font-size="10"
					text-anchor="middle"
					fill="white"
				>
					{['★ WEB', 'HTML', '88×31', 'I ♥ CSS'][i]}
				</text>
			</g>
		{/each}
	{:else if kind === 'feed' || kind === 'list'}
		<circle cx="25" cy="50" r="4" fill={accent} />
		<path
			d="M22 35a17 17 0 0 1 17 17m-17-30a30 30 0 0 1 30 30"
			fill="none"
			stroke={accent}
			stroke-width="5"
			stroke-linecap="round"
		/>
		{#each [0, 1, 2] as i (i)}
			{@render tile(66, 12 + i * 21, 38 + i * 6, 5, i === 0)}{@render tile(66, 21 + i * 21, 59, 3)}
		{/each}
	{:else if kind === 'marquee'}
		<g
			class="motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover/sample:-translate-x-4"
		>
			{#each [0, 1, 2, 3] as i (i)}{@render tile(6 + i * 49, 30, 44, 18, i % 2 === 0)}{/each}
		</g>
	{:else if kind === 'projects'}
		{#each [0, 1, 2] as i (i)}{@render tile(13 + i * 41, 12, 36, 22, i === 0)}{@render tile(
				13 + i * 41,
				38,
				22,
				4
			)}{@render tile(13 + i * 41, 46, 33, 3)}{/each}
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
