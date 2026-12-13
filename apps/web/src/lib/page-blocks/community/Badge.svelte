<script lang="ts" module>
	function tile(w: number, h: number, step: number, dots = false) {
		let path = '';
		for (let y = 0; y < h; y += step)
			for (let x = 0; x < w; x += step) {
				if (!dots && (x + y) % (step * 2)) continue;
				const n = dots ? 1 : step;
				path += `M${x} ${y}h${n}v${n}h-${n}z`;
			}
		return path;
	}
	const checks = tile(88, 31, 5),
		dots = tile(88, 31, 4, true);
	const rays = Array.from({ length: 16 }, (_, i) => {
		const end = (n: number) =>
			`${44 + Math.round(52 * Math.cos((n * Math.PI) / 16))} ${15 + Math.round(52 * Math.sin((n * Math.PI) / 16))}`;
		return `M44 15L${end(2 * i)} ${end(2 * i + 1)}z`;
	}).join('');
	const fonts = {
		Pixel: 'monospace',
		Mono: 'monospace',
		Bold: 'Arial, sans-serif',
		Italic: 'Georgia, serif',
		Serif: 'Georgia, serif'
	};
</script>

<script lang="ts">
	import type { Design } from './model.ts';
	import { lettering, pixelType } from './lettering.ts';
	let { d, label }: { d: Design; label: string } = $props();
	const hasArt = $derived(d.art.includes('1'));
	const width = $derived(hasArt ? 57 : 78);
	const lines = $derived(lettering(label, width));
	const size = $derived(Math.min(d.size, lines.length > 1 ? 11 : 19));
	const art = $derived(
		d.art
			.split('')
			.map((bit, i) => (bit === '1' ? `M${i % 9} ${Math.floor(i / 9)}h1v1h-1z` : ''))
			.join('')
	);
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	role="img"
	aria-label={label}
	width="88"
	height="31"
	viewBox="0 0 88 31"
	overflow="hidden"
>
	<g shape-rendering="crispEdges">
		<rect width="88" height="31" fill={d.paper} />
		<g fill={d.second}>
			{#if d.pattern === 'Dusk'}
				{#each Array(16) as _, i (i)}<rect
						y={i * 2}
						width="88"
						height="2"
						opacity={i / 15}
					/>{/each}
			{:else if d.pattern === 'Stripes'}
				{#each Array(11) as _, i (i)}<rect y={i * 3} width="88" height="1" />{/each}
			{:else if d.pattern !== 'Solid'}<path
					d={d.pattern === 'Checks' ? checks : d.pattern === 'Dots' ? dots : rays}
				/>{/if}
		</g>
		{#if d.border === 'Bevel'}
			<path d="M0 0H88L86 2H2V29L0 31Z" fill="#fff" opacity=".8" />
			<path d="M88 0V31H0L2 29H86V2Z" fill="#000" opacity=".65" />
		{:else if d.border !== 'None'}
			<rect
				x="1.5"
				y="1.5"
				width="85"
				height="28"
				fill="none"
				stroke={d.ink}
				stroke-dasharray={d.border === 'Stitch' ? '3 2' : undefined}
			/>
		{/if}
		{#if hasArt}<path transform="translate(5 6) scale(2)" fill={d.ink} d={art} />{/if}
	</g>
	{#each lines as line, i (i)}
		{@const path =
			d.font === 'Pixel' &&
			pixelType(line, width, size, hasArt ? 54 : 44, 15.5 + (i - (lines.length - 1) / 2) * 12)}
		{#if path}<path d={path} fill={d.ink} shape-rendering="crispEdges" />{:else}
			<text
				x={hasArt ? 54 : 44}
				y={16 + size * 0.32 + (i - (lines.length - 1) / 2) * 11}
				text-anchor="middle"
				fill={d.ink}
				font-family={fonts[d.font]}
				font-style={d.font === 'Italic' ? 'italic' : 'normal'}
				font-size={size}
				font-weight="bold"
				textLength={Math.min(width, Math.max(1, Array.from(line).length * size * 0.62))}
				lengthAdjust="spacingAndGlyphs"
			>
				{line}
			</text>
		{/if}
	{/each}
</svg>
