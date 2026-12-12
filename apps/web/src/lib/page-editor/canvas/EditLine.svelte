<script lang="ts">
	// Keep the rendered line in place until the user actually edits it. Commit
	// once, so clearing a title mid-edit doesn't substitute its domain as text.
	import type { Snippet } from 'svelte';
	let {
		value,
		label,
		placeholder = label,
		class: style,
		empty,
		emptyClass,
		onstart,
		onchange
	}: {
		value: string;
		label: string;
		placeholder?: string;
		class?: string;
		empty?: Snippet;
		emptyClass?: string;
		onstart: () => void;
		onchange: (value: string) => void;
	} = $props();
	let editing = $state(false);
	let input = $state<HTMLInputElement>();
	$effect(() => {
		if (editing) input?.focus({ preventScroll: true });
	});
</script>

{#if editing}
	<input
		bind:this={input}
		aria-label={label}
		{placeholder}
		{value}
		maxlength={300}
		class={[style, 'min-w-0 cursor-text border-none bg-transparent p-0 outline-none focus:ring-0']}
		onclick={(event) => event.stopPropagation()}
		onkeydown={(event) => {
			event.stopPropagation();
			if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
			event.preventDefault();
			if (event.key === 'Escape') event.currentTarget.value = value;
			const card = event.currentTarget.closest<HTMLElement>('[data-node]');
			event.currentTarget.blur();
			card?.focus({ preventScroll: true });
		}}
		onblur={(event) => {
			editing = false;
			const next = event.currentTarget.value.trim();
			if (next !== value) onchange(next);
		}}
	/>
{:else}
	<button
		type="button"
		data-draggable
		aria-label={value ? `Edit ${label.toLowerCase()}: ${value}` : `Add ${label.toLowerCase()}`}
		class={[
			!value && emptyClass ? emptyClass : style,
			'cursor-text hover:underline hover:decoration-dotted hover:underline-offset-4'
		]}
		onclick={(event) => {
			event.stopPropagation();
			onstart();
			editing = true;
		}}
	>
		{#if !value && empty}{@render empty()}{:else}{value || placeholder}{/if}
	</button>
{/if}
