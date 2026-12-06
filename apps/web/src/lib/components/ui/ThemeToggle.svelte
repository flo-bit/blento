<script lang="ts">
	import { ModeWatcher, toggleMode } from 'mode-watcher';
	import { cn } from '#lib/cn.ts';
	import { MODE_SCRIPT } from '#lib/helpers/csp.ts';

	let { class: className }: { class?: string } = $props();
</script>

<!-- Applies the stored or system light/dark mode before first paint. mode-watcher's own script
     varies with its build, so a constant copy is injected instead and allowed by its CSP hash. -->
<ModeWatcher defaultMode="system" disableHeadScriptInjection />
<svelte:head>
	{@html `<script>${MODE_SCRIPT}</` + 'script>'}
</svelte:head>

<button
	type="button"
	onclick={toggleMode}
	class={cn(
		'theme-toggle text-base-800 dark:text-base-200 hover:text-accent-600 dark:hover:text-accent-400 focus-visible:outline-base-900 dark:focus-visible:outline-base-100 flex cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-2xl p-2 text-sm font-semibold transition-all duration-800 hover:scale-101 hover:duration-300 focus-visible:outline-2 active:scale-98 active:duration-100 motion-reduce:transition-none',
		className
	)}
>
	<svg
		xmlns="http://www.w3.org/2000/svg"
		width="20"
		height="20"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.5"
		stroke-linecap="round"
		stroke-linejoin="round"
		class="block size-4 shrink-0 dark:hidden"
		aria-hidden="true"
	>
		<circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path
			d="m4.93 4.93 1.41 1.41"
		/><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path
			d="m6.34 17.66-1.41 1.41"
		/><path d="m19.07 4.93-1.41 1.41" />
	</svg>
	<svg
		xmlns="http://www.w3.org/2000/svg"
		width="20"
		height="20"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.5"
		stroke-linecap="round"
		stroke-linejoin="round"
		class="hidden size-4 shrink-0 dark:block"
		aria-hidden="true"
	>
		<path
			d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"
		/>
	</svg>
	<span class="sr-only">Toggle theme</span>
</button>

<noscript>
	<style>
		.theme-toggle {
			display: none;
		}
	</style>
</noscript>
