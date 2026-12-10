<script lang="ts" module>
	// Once loaded, later pickers open without a loading state.
	let loaded = false;
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { Popover } from '@atmo-dev/kit';

	// Kit has this panel inside its post composer but does not export it.
	let {
		open = $bindable(false),
		onpicked,
		trigger
	}: {
		open?: boolean;
		onpicked: (emoji: string) => void;
		trigger: Snippet<[{ props: Record<string, unknown> }]>;
	} = $props();

	// The editor follows the system's light or dark (SystemMode.svelte).
	const light = new MediaQuery('prefers-color-scheme: light');

	// The picker and its emoji data are only fetched when a picker is first opened.
	let ready = $state(loaded);
	$effect(() => {
		if (ready || !open) return;
		let current = true;
		void import('emoji-picker-element').then(() => {
			loaded = true;
			if (current) ready = true;
		});
		return () => (current = false);
	});

	function attach(node: HTMLElement) {
		const pick = (event: Event) => {
			const detail = (event as CustomEvent<{ unicode?: string }>).detail;
			if (detail.unicode) onpicked(detail.unicode);
		};
		node.addEventListener('emoji-click', pick);
		return () => node.removeEventListener('emoji-click', pick);
	}
</script>

<Popover bind:open {trigger} class="p-2" aria-label="Choose an emoji">
	{#if ready}
		<emoji-picker
			{@attach attach}
			class={[
				'emoji',
				light.current ? 'light' : 'dark',
				'[--button-active-background:var(--base-300)] [--button-hover-background:var(--base-200)] [--input-border-color:var(--base-300)] [--input-font-color:var(--base-950)] [--input-placeholder-color:var(--base-600)] dark:[--button-active-background:var(--base-700)] dark:[--button-hover-background:var(--base-800)] dark:[--input-border-color:var(--base-800)] dark:[--input-font-color:var(--base-50)] dark:[--input-placeholder-color:var(--base-400)]'
			]}
		></emoji-picker>
	{:else}
		<div class="text-base-600 dark:text-base-400 grid h-80 w-80 place-items-center text-sm">
			Loading…
		</div>
	{/if}
</Popover>

<style>
	.emoji {
		--background: transparent;
		--border-size: 0;
		--border-color: transparent;
		--indicator-color: var(--accent-500);
		--outline-color: var(--accent-500);
		--num-columns: 8;
		--emoji-size: 1.35rem;
		width: 21rem;
		height: 22rem;
		max-width: calc(100vw - 2rem);
	}
</style>
