<script lang="ts" generics="T extends string">
	/** One of a few short options, side by side. A radio group. */
	let {
		options,
		value,
		label,
		onchange,
		size = 'sm'
	}: {
		options: readonly { value: T; label: string }[];
		value: T;
		label: string;
		onchange: (value: T) => void;
		size?: 'sm' | 'xs';
	} = $props();

	const name = $props.id();
</script>

<div
	role="radiogroup"
	aria-label={label}
	class="bg-base-200/70 dark:bg-base-800/70 inline-flex rounded-xl p-0.5"
>
	{#each options as option (option.value)}
		<label
			class={[
				'has-focus-visible:outline-accent-500 relative cursor-pointer rounded-[10px] font-medium transition-colors has-focus-visible:outline-2',
				size === 'sm' ? 'px-3 py-1 text-xs' : 'px-2 py-0.5 text-[11px]',
				option.value === value
					? 'bg-base-50 dark:bg-base-950 text-base-950 dark:text-base-50 shadow-sm'
					: 'text-base-600 dark:text-base-400 hover:text-base-900 dark:hover:text-base-100'
			]}
		>
			<input
				type="radio"
				{name}
				value={option.value}
				checked={option.value === value}
				onchange={() => onchange(option.value)}
				class="absolute inset-0 cursor-pointer appearance-none opacity-0"
			/>
			{option.label}
		</label>
	{/each}
</div>
