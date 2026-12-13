<script lang="ts">
	import Badge from './Badge.svelte';
	import type { Design } from './model.ts';
	let {
		value,
		label,
		placeholder,
		maxlength,
		badge,
		change
	}: {
		value: string;
		label: string;
		placeholder: string;
		maxlength: number;
		badge?: Design;
		change: (text: string) => void;
	} = $props();
	// Keep spaces and an empty selection while typing, but store the same trimmed
	// values as the creation form. External edits (including undo) reset the draft.
	let draft = $derived(value);
	function input(e: Event & { currentTarget: HTMLTextAreaElement | HTMLInputElement }) {
		draft = e.currentTarget.value.replace(/[\r\n]+/g, ' ');
		// Don't immediately refill a cleared name with its URL fallback.
		const text = draft.trim();
		if (text && text !== value) change(text);
	}
	function finish() {
		if (!draft.trim() && value) change('');
		draft = value;
	}
	function key(e: KeyboardEvent & { currentTarget: HTMLElement }) {
		if (e.key === 'Enter' && !e.isComposing) {
			e.preventDefault();
			e.currentTarget.blur();
		}
	}
</script>

{#if badge}
	<span class="badge" style:color={badge.ink}>
		<Badge d={badge} label={draft || placeholder} />
		<input
			aria-label={label}
			{maxlength}
			value={draft}
			oninput={input}
			onkeydown={key}
			onblur={finish}
			style:left={badge.art.includes('1') ? '25px' : '4px'}
			style:width={badge.art.includes('1') ? '59px' : '80px'}
			style:font-family={badge.font === 'Pixel' || badge.font === 'Mono'
				? 'monospace'
				: badge.font === 'Bold'
					? 'Arial, sans-serif'
					: 'Georgia, serif'}
			style:font-style={badge.font === 'Italic' ? 'italic' : 'normal'}
			style:font-size="{Math.min(badge.size, 14)}px"
		/>
	</span>
{:else}
	<span class="field">
		<span aria-hidden="true">{draft || placeholder}&#8203;</span>
		<textarea
			rows="1"
			aria-label={label}
			{maxlength}
			{placeholder}
			value={draft}
			oninput={input}
			onkeydown={key}
			onblur={finish}></textarea>
	</span>
{/if}

<style>
	.field,
	.badge {
		display: grid;
		position: relative;
		min-width: 0;
		cursor: text;
	}
	.field > span {
		visibility: hidden;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	textarea,
	input {
		position: absolute;
		inset: 0;
		appearance: none;
		border: 0;
		box-shadow: none;
		padding: 0;
		margin: 0;
		font: inherit;
		color: inherit;
		text-align: inherit;
		background: transparent;
		resize: none;
		overflow: hidden;
		min-width: 0;
		width: 100%;
		height: 100%;
		overflow-wrap: anywhere;
		border-radius: 3px;
	}
	textarea:focus,
	.badge:focus-within {
		outline: 1px solid currentColor;
		outline-offset: 2px;
	}
	/* Keep the artwork in place; use native glyphs for caret and selection only while editing. */
	input {
		opacity: 0;
		text-align: center;
		font-weight: bold;
		outline: none;
	}
	input:focus {
		opacity: 1;
	}
	.badge:focus-within :global(svg > path),
	.badge:focus-within :global(svg > text) {
		visibility: hidden;
	}
</style>
