<script lang="ts">
	import type { Glyph } from '#lib/page/look.ts';

	// A small drawing of a look, in the current text colour. Shapes only: no card content.
	let { glyph }: { glyph: Glyph } = $props();
	const soft = 'fill-current opacity-30';
	const hard = 'fill-current';
</script>

<svg viewBox="0 0 32 20" class="h-5 w-8" aria-hidden="true">
	{#if glyph === 'auto'}
		<rect x="1" y="1" width="12" height="18" rx="2" class={soft} />
		<rect x="15" y="1" width="16" height="8" rx="2" class={hard} />
		<rect x="15" y="11" width="16" height="8" rx="2" class={soft} />
	{:else if ['brand', 'ink', 'clear', 'profile', 'signature'].includes(glyph)}
		{@const wide = glyph === 'profile' || glyph === 'signature'}
		{@const color = glyph === 'brand' || glyph === 'signature'}
		{#if glyph !== 'clear'}<rect
				x={wide ? 1 : 6}
				y="1"
				width={wide ? 30 : 20}
				height="18"
				rx="4"
				class={color ? 'fill-blue-500' : soft}
			/>{/if}
		<path
			transform={wide ? 'translate(5 6) scale(.8)' : 'translate(10 4) scale(1.2)'}
			fill={color ? 'white' : 'currentColor'}
			d="M5 4C-2-5-1 5 2 5C-1 6 3 12 5 6C7 12 11 6 8 5C11 5 12-5 5 4Z"
		/>
		{#if wide}<rect
				x="16"
				y="7"
				width="10"
				height="2"
				rx="1"
				fill={color ? 'white' : 'currentColor'}
			/><rect
				x="16"
				y="11"
				width="7"
				height="2"
				rx="1"
				fill={color ? 'white' : 'currentColor'}
				opacity=".55"
			/>{/if}
	{:else if ['bare', 'colour', 'soft-circle', 'solid-circle', 'soft-square', 'solid-square'].includes(glyph)}
		{#each ['#1686ff', '#de2473', '#e83926'] as color, i (i)}
			{@const solid = glyph.startsWith('solid')}
			{#if glyph.includes('-')}<rect
					x={i * 11}
					y="5"
					width="10"
					height="10"
					rx={glyph.endsWith('circle') ? 5 : 2.5}
					fill={solid ? color : 'currentColor'}
					opacity={solid ? 1 : 0.18}
				/>{/if}
			<circle
				cx={5 + i * 11}
				cy="10"
				r={glyph.includes('-') ? 2 : 3.3}
				fill={solid ? 'white' : glyph === 'colour' ? color : 'currentColor'}
			/>
		{/each}
	{:else if glyph === 'split'}
		<rect x="1" y="1" width="13" height="18" rx="2" class={soft} />
		<rect x="17" y="5" width="14" height="3" rx="1.5" class={hard} />
		<rect x="17" y="11" width="9" height="2" rx="1" class={soft} />
	{:else if glyph === 'poster'}
		<rect x="1" y="1" width="30" height="18" rx="2" class={soft} />
		<rect x="4" y="11" width="16" height="3" rx="1.5" class={hard} />
		<rect x="4" y="15.5" width="9" height="1.5" rx=".75" class={hard} />
	{:else if glyph === 'ticket'}
		<rect x="1" y="1" width="8" height="18" rx="2" class={hard} />
		<rect x="11" y="1" width="20" height="18" rx="2" class={soft} />
		<rect x="14" y="6" width="12" height="2.5" rx="1.25" class={hard} />
	{:else if glyph === 'rows'}
		{#each [2, 8.5, 15] as y (y)}
			<rect x="1" {y} width="4" height="3.5" rx="1" class={hard} />
			<rect x="7" {y} width="24" height="3.5" rx="1.75" class={soft} />
		{/each}
	{:else if glyph === 'grid'}
		{#each [1, 9, 17, 25] as x (x)}
			<rect {x} y="2" width="6" height="16" rx="1.5" class={x === 1 ? hard : soft} />
		{/each}
	{:else if glyph === 'mosaic'}
		<rect x="1" y="1" width="17" height="18" rx="2" class={hard} />
		<rect x="20" y="1" width="11" height="8" rx="2" class={soft} />
		<rect x="20" y="11" width="11" height="8" rx="2" class={soft} />
	{:else if glyph === 'stack'}
		<rect x="9" y="2" width="16" height="15" rx="2" class={soft} transform="rotate(8 17 10)" />
		<rect x="7" y="2.5" width="16" height="15" rx="2" class={hard} transform="rotate(-5 15 10)" />
	{:else if glyph === 'strip'}
		{#each [1, 12, 23] as x (x)}
			<rect {x} y="4" width="9" height="12" rx="1.5" class={x === 12 ? hard : soft} />
		{/each}
	{:else if glyph === 'feature'}
		<rect x="1" y="1" width="30" height="11" rx="2" class={soft} />
		<rect x="1" y="14" width="19" height="2.5" rx="1.25" class={hard} />
		<rect x="1" y="17.5" width="11" height="1.5" rx=".75" class={soft} />
	{:else if glyph === 'cover'}
		<rect x="7" y="1" width="18" height="18" rx="2" class={hard} />
	{:else if glyph === 'type'}
		<rect x="3" y="4" width="26" height="5" rx="2.5" class={hard} />
		<rect x="8" y="12" width="16" height="3" rx="1.5" class={soft} />
	{:else if glyph === 'disc'}
		<circle cx="16" cy="10" r="9" class={soft} />
		<circle cx="16" cy="10" r="3" class={hard} />
	{:else if glyph === 'dial'}
		<circle cx="16" cy="10" r="9" class={soft} />
		<path d="M16 4.5V10l4 2.5" fill="none" stroke="currentColor" stroke-width="1.75" />
	{:else if glyph === 'quote'}
		<rect x="3" y="3" width="26" height="3" rx="1.5" class={hard} />
		<rect x="3" y="8.5" width="22" height="3" rx="1.5" class={hard} />
		<rect x="3" y="14" width="12" height="3" rx="1.5" class={soft} />
	{:else if glyph === 'chart'}
		{#each [1, 6, 11, 16, 21, 26] as x, i (x)}
			{#each [2, 8, 14] as y, j (y)}
				<rect {x} {y} width="4" height="4" rx="1" class={(i + j) % 3 ? soft : hard} />
			{/each}
		{/each}
	{:else if glyph === 'pull'}
		<path
			d="M3 9.5C3 5.5 5 3.5 8 3v2.2C6.6 5.6 6 6.4 6 7.5h2v4H3ZM10 9.5c0-4 2-6 5-6.5v2.2c-1.4.4-2 1.2-2 2.3h2v4h-5Z"
			class={hard}
		/>
		<rect x="18" y="5" width="11" height="2.25" rx="1.125" class={soft} />
		<rect x="3" y="14.5" width="20" height="2.25" rx="1.125" class={soft} />
	{:else if glyph === 'commits'}
		<rect x="5" y="1" width="1.5" height="18" class={soft} />
		{#each [4, 10, 16] as y, i (y)}
			<circle cx="5.75" cy={y} r="2.25" class={hard} />
			<rect x="11" y={y - 1.25} width={[18, 12, 15][i]} height="2.5" rx="1.25" class={soft} />
		{/each}
	{:else if glyph === 'paragraph'}
		{#each [22, 26, 24, 14] as width, i (i)}
			<rect x="3" y={2.5 + i * 4.25} {width} height="2.25" rx="1.125" class={hard} />
		{/each}
	{:else if glyph === 'note'}
		<path d="M6 1h20a2 2 0 0 1 2 2v9l-7 7H6a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2Z" class={soft} />
		<path d="M28 12h-5a2 2 0 0 0-2 2v5Z" class={hard} />
		<rect x="8" y="5" width="14" height="2" rx="1" class={hard} />
		<rect x="8" y="9.5" width="9" height="2" rx="1" class={hard} />
	{:else if glyph === 'code'}
		<path
			d="M11 4.5 5 10l6 5.5M21 4.5l6 5.5-6 5.5M18 3l-4 14"
			fill="none"
			stroke="currentColor"
			stroke-width="1.75"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
	{:else if glyph === 'highlight'}
		<rect x="2" y="7" width="28" height="9" rx="1.5" class={soft} />
		<rect x="5" y="8" width="22" height="3.5" rx="1.75" class={hard} />
	{:else if glyph === 'icon'}
		<rect x="7" y="1" width="18" height="18" rx="4" class={soft} />
		<circle cx="16" cy="10" r="4.5" class={hard} />
	{:else if glyph === 'streets'}
		<rect x="1" y="1" width="30" height="18" rx="2" class={soft} />
		<path
			d="M1 13h30M11 1v18M11 7l20-4"
			fill="none"
			stroke="currentColor"
			stroke-width="1.5"
			opacity=".55"
		/>
		<circle cx="21" cy="9" r="2.75" class={hard} />
	{:else if glyph === 'map'}
		<rect x="1" y="1" width="30" height="18" rx="2" class={soft} />
		<path d="M1 12c7 4 11-5 17-2s8-3 13-4v11a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2Z" class={soft} />
		<circle cx="16" cy="9" r="3" class={hard} />
		<path d="M16 16l-2.6-5h5.2z" class={hard} />
	{/if}
</svg>
