<script lang="ts">
	import type { Snippet } from 'svelte';

	// The surface of a card on a site (cards/_base/BaseCard): same radius, colours and type.
	let {
		tilt = 0,
		delay = 0,
		float = true,
		class: className = '',
		children
	}: {
		tilt?: number;
		delay?: number;
		/** Drift gently (never with reduced motion). */
		float?: boolean;
		class?: string;
		children: Snippet;
	} = $props();
</script>

<div
	class={[
		'card-shape rounded-card bg-base-200/50 dark:bg-base-950/50 text-base-900 dark:text-base-50 relative isolate overflow-hidden',
		float && 'drift',
		className
	]}
	style:--tilt="{tilt}deg"
	style:animation-delay="{delay}s"
>
	{@render children()}
</div>

<style>
	.card-shape {
		transform: rotate(var(--tilt));
	}
	@media (prefers-reduced-motion: no-preference) {
		.drift {
			animation: drift 8s ease-in-out infinite;
		}
	}
	@keyframes drift {
		0%,
		100% {
			transform: rotate(var(--tilt)) translateY(0);
		}
		50% {
			transform: rotate(calc(var(--tilt) * 0.7)) translateY(-6px);
		}
	}
</style>
