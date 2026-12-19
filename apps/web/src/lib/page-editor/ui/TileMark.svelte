<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { AtmosphereLogo } from '@atmo-dev/kit/logos';
	import type { IconNode } from '@sketchyicons/svelte';
	import type { TileLogo } from '../tile-logos.ts';
	let { logo, icon, size = 22 }: { logo?: TileLogo; icon: IconNode; size?: number } = $props();
</script>

{#if logo?.kind === 'kit'}<AtmosphereLogo
		logo={logo.logo}
		alt=""
		mono={logo.mono}
		size={Math.round(size * (logo.scale ?? 1))}
	/>{:else if logo?.kind === 'simple'}<svg
		aria-hidden="true"
		width={size - 2}
		height={size - 2}
		viewBox="0 0 24 24"
		fill={logo.mono ? 'currentColor' : `#${logo.icon.hex}`}
	>
		<path d={logo.icon.path} />
	</svg>{:else}<Icon img={icon} {size} />{/if}
