<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { CalendarDays } from '@sketchyicons/svelte';
	let { value, select }: { value: string; select: (date: string) => void } = $props();
	let input: HTMLInputElement;
	function open() {
		// The text field is authoritative. Never parse a year, range or local date.
		input.value = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
		if (input.showPicker) input.showPicker();
		else input.click();
	}
</script>

<span class="relative shrink-0">
	<button
		type="button"
		title="Choose date"
		aria-label="Choose date"
		onclick={open}
		class="grid size-8 cursor-pointer place-items-center rounded-full hover:bg-current/10"
	>
		<Icon img={CalendarDays} size={16} />
	</button>
	<input
		type="date"
		tabindex="-1"
		aria-label="Calendar date"
		class="pointer-events-none absolute inset-0 size-full min-w-0 opacity-0"
		bind:this={input}
		onchange={() => {
			if (input.value) select(input.value);
		}}
	/>
</span>
