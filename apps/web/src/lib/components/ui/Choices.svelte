<script lang="ts" generics="T extends string">
	import { cn } from '#lib/cn.ts';

	// One of a few options, each with a line of explanation. A radio group.
	let {
		options,
		value,
		label,
		onchange,
		class: className
	}: {
		options: readonly { value: T; label: string; description?: string }[];
		value: T;
		/** What is being chosen, for screen readers. */
		label: string;
		onchange: (value: T) => void;
		class?: string;
	} = $props();

	const name = $props.id();
</script>

<div role="radiogroup" aria-label={label} class={cn('grid gap-2', className)}>
	{#each options as option (option.value)}
		<label
			class="rounded-ui border-base-300 dark:border-base-800 hover:border-base-400 dark:hover:border-base-700 has-checked:border-accent-700 dark:has-checked:border-accent-300 has-checked:bg-accent-50 dark:has-checked:bg-accent-950/30 has-focus-visible:outline-accent-700 dark:has-focus-visible:outline-accent-300 block cursor-pointer border px-3.5 py-2.5 transition-colors duration-(--atmo-duration) has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
		>
			<input
				type="radio"
				{name}
				value={option.value}
				checked={option.value === value}
				onchange={() => onchange(option.value)}
				class="sr-only"
			/>
			<span class="text-base-950 dark:text-base-50 block text-sm font-medium">{option.label}</span>
			{#if option.description}
				<span class="text-base-600 dark:text-base-400 mt-0.5 block text-xs">
					{option.description}
				</span>
			{/if}
		</label>
	{/each}
</div>
