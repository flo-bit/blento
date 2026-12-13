<script lang="ts">
	import { ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { fonts, resolveFont, resolveTheme } from '@atmo-dev/kit/page-theme';
	import type { EditorState } from '../editor.svelte.ts';
	import { pairs, applyPair } from '../appearance.ts';
	let { ed }: { ed: EditorState } = $props();
	const current = $derived(resolveTheme(ed.doc.site.value.theme));
	const choices = Object.values(pairs);
	const active = $derived(
		choices.find(
			(pair) => pair.heading === current.headingFont.id && pair.body === current.bodyFont.id
		)
	);
	function select(name: string) {
		const pair = choices.find((pair) => pair.name === name);
		if (pair) ed.edit((draft) => applyPair(draft, pair));
	}
</script>

<ToggleGroup
	aria-label="Font pairings"
	class="grid w-full grid-cols-2 gap-2 bg-transparent! p-0 shadow-none!"
	bind:value={() => active?.name ?? '', select}
>
	{#each choices as pair (pair.name)}
		<ToggleGroupItem
			value={pair.name}
			aria-label={pair.name}
			class="border-base-200 dark:border-base-700 data-[state=on]:border-accent-500 data-[state=on]:bg-accent-500/10! grid min-w-0 justify-items-start gap-0.5 rounded-xl! border px-3 py-2.5 text-left"
		>
			<span class="text-xl font-bold" style:font-family={resolveFont(fonts[pair.heading]).stack}>
				{pair.name}
			</span>
			<span class="text-xs font-normal" style:font-family={resolveFont(fonts[pair.body]).stack}>
				Field notes
			</span>
		</ToggleGroupItem>
	{/each}
</ToggleGroup>
