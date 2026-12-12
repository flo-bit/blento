<script lang="ts">
	// Keep the rendered line in place until the user actually edits it. Commit
	// once, so clearing a title mid-edit doesn't substitute its domain as text.
	import type { Snippet } from 'svelte';
	import { caretOffset } from './caret.ts';
	let {
		value,
		label,
		placeholder = label,
		class: style,
		empty,
		emptyClass,
		wrap = false,
		onstart,
		onchange
	}: {
		value: string;
		label: string;
		placeholder?: string;
		class?: string;
		empty?: Snippet;
		emptyClass?: string;
		wrap?: boolean;
		onstart: () => void;
		onchange: (value: string) => void;
	} = $props();
	let editing = $state(false);
	let caret: number | undefined;
	let input = $state<HTMLInputElement | HTMLTextAreaElement>();
	let height = $state(0);
	$effect(() => {
		if (!editing || !input) return;
		input.focus({ preventScroll: true });
		if (caret !== undefined) input.setSelectionRange(caret, caret);
	});
	function key(event: KeyboardEvent) {
		event.stopPropagation();
		const save = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's';
		if (!input || event.isComposing || (!save && event.key !== 'Enter' && event.key !== 'Escape'))
			return;
		event.preventDefault();
		if (event.key === 'Escape') input.value = value;
		const card = input.closest<HTMLElement>('[data-node]');
		input.blur();
		card?.focus({ preventScroll: true });
	}
	function finish() {
		editing = false;
		if (!input || input.value === value) return;
		const next = input.value.replace(/[\r\n]+/g, ' ').trim();
		if (next !== value) onchange(next);
	}
	const field = $derived({
		'aria-label': label,
		'data-commit-on-blur': '',
		placeholder,
		value,
		maxlength: 300,
		class: `${style ?? ''} field-sizing-content min-w-0 cursor-text border-none bg-transparent p-0 outline-none focus:ring-0`,
		onclick: (event: MouseEvent) => event.stopPropagation(),
		onkeydown: key,
		onblur: finish
	});
</script>

{#if editing && wrap}
	<!-- The same wrapping width and line box as the label, even on a narrow phone. -->
	<textarea
		{...field}
		bind:this={input}
		rows="1"
		style:height={`${height}px`}
		style:resize="none"
		style:overflow-y="auto"
		style:display="block"></textarea>
{:else if editing}
	<input {...field} bind:this={input} />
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
			caret = caretOffset(event);
			if (wrap)
				height =
					parseFloat(getComputedStyle(event.currentTarget).height) ||
					event.currentTarget.offsetHeight;
			onstart();
			editing = true;
		}}
	>
		{#if !value && empty}{@render empty()}{:else}{value || placeholder}{/if}
	</button>
{/if}
