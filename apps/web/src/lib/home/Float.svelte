<script lang="ts">
	import type { Snippet } from 'svelte';

	// An example card, lightly tilted, drifting a little (not with reduced motion).
	let {
		tilt = 0,
		delay = 0,
		class: className = '',
		children
	}: { tilt?: number; delay?: number; class?: string; children: Snippet } = $props();
</script>

<div
	class={[
		'float bg-base-50 dark:bg-base-800 border-base-900 dark:border-base-600 relative overflow-hidden border-2 shadow-[5px_6px_0_var(--accent-400)]',
		className
	]}
	style:--tilt="{tilt}deg"
	style:animation-delay="{delay}s"
>
	{@render children()}
</div>

<style>
	.float {
		border-radius: 26px 22px 28px 23px / 23px 28px 22px 26px;
		transform: rotate(var(--tilt));
	}
	@media (prefers-reduced-motion: no-preference) {
		.float {
			animation: drift 7s ease-in-out infinite;
		}
	}
	@keyframes drift {
		0%,
		100% {
			transform: rotate(var(--tilt)) translateY(0);
		}
		50% {
			transform: rotate(calc(var(--tilt) * 0.6)) translateY(-7px);
		}
	}
</style>
