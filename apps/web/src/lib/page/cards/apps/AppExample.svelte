<script lang="ts">
	import type { Snippet } from 'svelte';
	import CardExample from '../CardExample.svelte';

	let { hint, children }: { hint: string; children: Snippet } = $props();
</script>

<div class="example">
	<div class="layout">
		<div class="sample"><CardExample>{@render children()}</CardExample></div>
		<p>{hint}</p>
	</div>
</div>

<style>
	.example {
		container: example / size;
		height: 100%;
	}
	.layout {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		height: 100%;
		gap: clamp(4px, 5cqmin, 16px);
		padding: clamp(6px, 7cqmin, 20px);
		text-align: center;
	}
	.sample {
		position: relative;
		min-width: 0;
		overflow: hidden;
	}
	p {
		font-size: clamp(12px, 8cqmin, 14px);
		line-height: 1.25;
		font-weight: 550;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}
	@container example (height < 100px) and (width >= 180px) {
		.layout {
			grid-template: 1fr / 38% 1fr;
			align-items: center;
		}
		.sample {
			height: 100%;
		}
	}
</style>
