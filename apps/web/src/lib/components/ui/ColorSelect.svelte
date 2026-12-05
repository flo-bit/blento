<script lang="ts" module>
	export type ColorChoice = { class?: string; label: string; value?: string };
</script>

<script lang="ts">
	import { cn } from '#lib/cn.ts';

	let {
		colors,
		selected = $bindable(),
		label,
		onselected,
		class: className
	}: {
		colors: ColorChoice[];
		selected?: ColorChoice;
		/** What is being chosen, for screen readers: "Accent color". */
		label: string;
		onselected?: (color: ColorChoice, previous: ColorChoice | undefined) => void;
		class?: string;
	} = $props();

	const name = $props.id();
</script>

<div
	role="radiogroup"
	aria-label={label}
	class={cn('flex flex-wrap items-center gap-2', className)}
>
	{#each colors as color (color.label)}
		<label
			class={cn(
				'relative flex cursor-pointer items-center justify-center rounded-full p-0.5 ring-current transition-transform duration-100 hover:scale-105 active:scale-95 has-checked:ring-3 motion-reduce:transition-none',
				'has-focus-visible:outline-base-900 dark:has-focus-visible:outline-base-100 has-focus-visible:outline-2 has-focus-visible:outline-offset-2',
				color.class
			)}
			style={color.value ? `color: ${color.value}` : undefined}
			title={color.label}
		>
			<input
				type="radio"
				{name}
				value={color.label}
				aria-label={color.label}
				class="sr-only"
				checked={selected?.label === color.label}
				onchange={() => {
					const previous = selected;
					selected = color;
					onselected?.(color, previous);
				}}
			/>
			<span aria-hidden="true" class="size-7 rounded-full bg-current"></span>
		</label>
	{/each}
</div>
