<script lang="ts">
	import type { Snippet } from 'svelte';
	import { pickerArt } from './art.ts';

	// An object drawing for an Add menu tile. Tiles without one keep their mark (`children`).
	let {
		tile,
		layout = false,
		children
	}: { tile: string; layout?: boolean; children: Snippet } = $props();
	const art = $derived(pickerArt(tile, layout));
</script>

{#if art}<svg
		data-picker-art
		viewBox={layout ? '0 0 114 62' : '0 0 48 44'}
		aria-hidden="true"
		class={['art', layout ? 'w-full' : 'h-11 w-12']}
	>
		<!-- Static drawings from art.ts, never user content. -->
		{@html art}
	</svg>{:else}{@render children()}{/if}

<style>
	.art {
		display: block;
		overflow: visible;
		--pa-ink: #1f2133;
		--pa-body: #25252e;
		--pa-plate: #fff;
		--pa-sun: #fde047;
		--pa-indigo: #6366f1;
		--pa-indigo-s: #a5b4fc;
		--pa-indigo-w: #e0e7ff;
		--pa-blue: #3b82f6;
		--pa-blue-s: #93c5fd;
		--pa-blue-w: #dbeafe;
		--pa-sky: #0ea5e9;
		--pa-sky-s: #7dd3fc;
		--pa-sky-w: #e0f2fe;
		--pa-cyan: #06b6d4;
		--pa-cyan-s: #67e8f9;
		--pa-cyan-w: #cffafe;
		--pa-teal: #14b8a6;
		--pa-teal-s: #5eead4;
		--pa-teal-w: #ccfbf1;
		--pa-green: #22c55e;
		--pa-green-s: #86efac;
		--pa-green-w: #dcfce7;
		--pa-lime: #84cc16;
		--pa-lime-s: #bef264;
		--pa-lime-w: #ecfccb;
		--pa-yellow: #facc15;
		--pa-yellow-s: #fde68a;
		--pa-yellow-w: #fef9c3;
		--pa-amber: #f59e0b;
		--pa-amber-s: #fcd34d;
		--pa-amber-w: #fef3c7;
		--pa-orange: #f97316;
		--pa-orange-s: #fdba74;
		--pa-orange-w: #ffedd5;
		--pa-red: #ef4444;
		--pa-red-s: #fca5a5;
		--pa-red-w: #fee2e2;
		--pa-pink: #ec4899;
		--pa-pink-s: #f9a8d4;
		--pa-pink-w: #fce7f3;
		--pa-fuchsia: #d946ef;
		--pa-fuchsia-s: #f0abfc;
		--pa-fuchsia-w: #fae8ff;
		--pa-violet: #8b5cf6;
		--pa-violet-s: #c4b5fd;
		--pa-violet-w: #ede9fe;
		--pa-sand: #c79f6c;
		--pa-sand-s: #e4cfab;
		--pa-sand-w: #f8f0e1;
	}
	/* Dark panels: slightly brighter mains, calmer washes, a record that stays visible. */
	:global(.dark) .art {
		--pa-body: #3d3d4a;
		--pa-plate: #f6f6f9;
		--pa-indigo: #7c7ff5;
		--pa-blue: #5596f8;
		--pa-violet: #9d76f8;
		--pa-indigo-w: #cdd6fd;
		--pa-blue-w: #c6dcfd;
		--pa-sky-w: #c9e9fd;
		--pa-cyan-w: #b4f3fb;
		--pa-teal-w: #b0f5e6;
		--pa-green-w: #c3f8d3;
		--pa-lime-w: #dff8ae;
		--pa-yellow-w: #fdf3a4;
		--pa-amber-w: #fde9a8;
		--pa-orange-w: #fedcb4;
		--pa-red-w: #fdcfcf;
		--pa-pink-w: #fad3e8;
		--pa-fuchsia-w: #f5d3fd;
		--pa-violet-w: #ddd5fd;
		--pa-sand-w: #efe2ca;
	}
	@media (prefers-reduced-motion: no-preference) {
		.art :global(.pa-slide) {
			transition: transform 0.3s;
		}
		:global(.group\/tile:hover) .art :global(.pa-slide) {
			transform: translateX(-12px);
		}
	}
</style>
