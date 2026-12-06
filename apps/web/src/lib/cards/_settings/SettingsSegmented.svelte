<script lang="ts" generics="T extends string">
	import { ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';

	type Option = { value: T; label: string };

	let {
		value = $bindable(),
		options,
		columns,
		label
	}: {
		value: T;
		options: Option[];
		/** Wrap into rows of this many (for more options than fit on one line). */
		columns?: number;
		/** What is being chosen, for screen readers. */
		label?: string;
	} = $props();
</script>

<!-- Kit's toggle group, always with one option on: clicking the active one keeps it. -->
<ToggleGroup
	class={columns ? 'grid w-full' : 'w-full flex-nowrap'}
	style={columns ? `grid-template-columns: repeat(${columns}, minmax(0, 1fr))` : undefined}
	aria-label={label}
	bind:value={
		() => value,
		(next) => {
			if (next) value = next as T;
		}
	}
>
	{#each options as option (option.value)}
		<ToggleGroupItem value={option.value} class="min-w-0 flex-1 px-1.5">
			{option.label}
		</ToggleGroupItem>
	{/each}
</ToggleGroup>
