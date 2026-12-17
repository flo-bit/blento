<script lang="ts">
	// The card inventory, grouped as in the Add menu, each with an example at its default size.
	// Route-free: `href` makes the link to a card's page.
	import { defaultSize, grouped, search, type Entry } from './catalog.ts';
	import Preview from './Preview.svelte';

	let {
		query = '',
		href,
		phone = false
	}: { query?: string; href: (entry: Entry) => string; phone?: boolean } = $props();
	const sections = $derived(grouped(search(query)));
</script>

{#each sections as section (section.group)}
	<section class="mb-10">
		<h2 class="text-base-500 mb-3 text-sm font-medium">{section.group}</h2>
		<div class="flex flex-wrap items-start gap-x-6 gap-y-8">
			{#each section.entries as entry (entry.id)}
				{@const example = entry.examples[0]}
				<a
					href={href(entry)}
					data-card-entry={entry.id}
					class="group focus-visible:outline-accent-500 flex flex-col gap-2 rounded-lg outline-offset-4"
				>
					<div class="pointer-events-none" inert>
						{#if example}
							<Preview
								{entry}
								{example}
								variant={{ size: defaultSize(entry), look: 'auto', phone }}
							/>
						{/if}
					</div>
					<span class="text-sm font-medium group-hover:underline">{entry.name}</span>
				</a>
			{/each}
		</div>
	</section>
{:else}
	<p class="text-base-500 text-sm">No card matches.</p>
{/each}
