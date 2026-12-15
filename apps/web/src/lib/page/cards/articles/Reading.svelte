<script lang="ts">
	import { Modal } from '@atmo-dev/kit';
	import Pager from '../fit/Pager.svelte';
	import { safeHref } from '../../safe.ts';
	type Entry = { uri: string; title: string; text?: string; href?: string };
	let { entries, name }: { entries: Entry[]; name: string } = $props();
	let selected = $state<Entry>();
</script>

<Pager label={name}>
	{#each entries as entry (entry.uri)}
		<div role="listitem">
			<button
				class="flex size-full flex-col justify-center gap-2 overflow-hidden p-4 text-left"
				onclick={() => (selected = entry)}
			>
				<span class="max-w-full truncate text-xs opacity-70">{name}</span>
				<strong class="line-clamp-2 font-serif text-lg leading-tight wrap-anywhere">
					{entry.title}
				</strong>
				{#if entry.text}<span class="line-clamp-3 text-sm wrap-anywhere">{entry.text}</span>{/if}
			</button>
		</div>
	{/each}
</Pager>
{#if selected}
	<Modal
		bind:open={
			() => !!selected,
			(open) => {
				if (!open) selected = undefined;
			}
		}
		title={name}
	>
		<div class="grid gap-3 p-4 wrap-anywhere">
			<h2 class="font-serif text-xl font-bold">{selected.title}</h2>
			{#if selected.text}<p class="whitespace-pre-wrap">{selected.text}</p>{/if}
			{#if selected.href && safeHref(selected.href)}<a
					class="font-semibold"
					href={safeHref(selected.href)}
					target="_blank"
					rel="noopener noreferrer"
				>
					Open original ↗
				</a>{/if}
		</div>
	</Modal>
{/if}
