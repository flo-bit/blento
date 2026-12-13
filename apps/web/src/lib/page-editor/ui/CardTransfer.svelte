<script lang="ts">
	import { Button, Select } from '@atmo-dev/kit';
	import type { EditorState } from '../editor.svelte.ts';
	import { cardOf, destinations, duplicateCard, transfer } from '../compose.ts';
	let { ed, id }: { ed: EditorState; id: string } = $props();
	const card = $derived(cardOf(ed, id));
	const options = $derived(card ? destinations(ed, card) : []);
	const key = (entry: (typeof options)[number]) => JSON.stringify([entry.page, entry.section]);
	let chosen = $state('');
	const target = $derived(options.find((o) => key(o) === chosen) ?? options[0]);
</script>

{#if card}
	{#if target}
		<details
			class="border-base-200 dark:border-base-700 min-w-0 border-t pt-2 text-sm"
			ontoggle={(e) => {
				if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: 'nearest' });
			}}
		>
			<summary class="cursor-pointer py-1 font-medium">Move or copy</summary>
			<div class="mt-2 grid min-w-0 gap-2">
				<Select
					aria-label="Destination section"
					class="w-full min-w-0 truncate"
					value={key(target)}
					onchange={(e) => (chosen = e.currentTarget.value)}
				>
					{#each options as entry (key(entry))}<option value={key(entry)}>
							{entry.label}
						</option>{/each}
				</Select>
				<div class="grid grid-cols-2 gap-2">
					<Button
						size="sm"
						variant="secondary"
						onclick={() => card && transfer(ed, card, target, 'move')}
					>
						Move
					</Button>
					<Button
						size="sm"
						variant="secondary"
						onclick={() => card && transfer(ed, card, target, 'copy')}
					>
						Copy
					</Button>
				</div>
				<Button size="sm" variant="ghost" onclick={() => card && duplicateCard(ed, card)}>
					Duplicate here
				</Button>
			</div>
		</details>
	{:else}
		<Button size="sm" variant="ghost" onclick={() => card && duplicateCard(ed, card)}>
			Duplicate card
		</Button>
	{/if}
{/if}
