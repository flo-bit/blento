<script lang="ts">
	import { safeSrc } from '../../safe.ts';
	import AppExample from './AppExample.svelte';

	let { artwork, hint, pet = false }: { artwork: string; hint: string; pet?: boolean } = $props();
</script>

<AppExample {hint}>
	<div class="stage" class:pet>
		<div class="figure">
			<img src={safeSrc(artwork)} alt="" />
			{#if pet}
				<svg viewBox="0 0 7 6" class="text-accent-500 accent:text-current" aria-hidden="true">
					<path
						fill="currentColor"
						d="M1 0h2v1h1V0h2v1h1v2H6v1H5v1H4v1H3V5H2V4H1V3H0V1h1z"
						shape-rendering="crispEdges"
					/>
				</svg>
			{/if}
		</div>
	</div>
</AppExample>

<style>
	.stage {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		container-type: size;
	}
	.figure {
		position: relative;
		height: min(91cqh, 146cqw, 192px);
		aspect-ratio: 27 / 48;
	}
	.pet .figure {
		height: min(64cqh, 65cqw, 108px);
		aspect-ratio: 14 / 12;
		margin-top: 15cqh;
	}
	.figure::before {
		content: '';
		position: absolute;
		inset: 92% -4% -4%;
		border-radius: 50%;
		background: currentColor;
		opacity: 0.18;
	}
	img {
		position: relative;
		width: 100%;
		height: 100%;
		image-rendering: pixelated;
	}
	svg {
		position: absolute;
		width: 24%;
		top: -30%;
		right: 2%;
	}
</style>
