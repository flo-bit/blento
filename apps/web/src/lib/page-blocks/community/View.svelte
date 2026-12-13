<script lang="ts">
	import type { ViewProps } from '../types.ts';
	import Directory from './Directory.svelte';
	import Guestbook from './Guestbook.svelte';
	import Now from './Now.svelte';
	let { kind, items, options }: ViewProps = $props();
</script>

{#if items.length}
	{#if kind === 'now'}<Now {items} {options} />
	{:else if kind === 'guestbook'}<Guestbook {items} {options} />
	{:else}<Directory {items} {options} {kind} />{/if}
{/if}
