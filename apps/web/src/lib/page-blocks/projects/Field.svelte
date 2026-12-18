<script lang="ts">
	/**
	 * Text edited in place, in the published typography: a transparent textarea over a hidden copy
	 * that gives it its size (as `community/Inline.svelte`). Commits on blur or Enter; Escape puts
	 * the stored text back. While the owner's text differs from the stored one it stays exactly as
	 * typed, whatever arrives meanwhile (import metadata, another field). A rejected commit keeps it
	 * and says why; only a successful commit or Escape ends it.
	 */
	import { commit, idle, shown, typed, type FieldDraft } from './field.ts';
	let {
		current = $bindable(),
		value,
		label,
		placeholder,
		maxlength,
		multiline = false,
		change,
		onediting
	}: {
		current?: FieldDraft;
		value: string;
		label: string;
		placeholder: string;
		maxlength: number;
		multiline?: boolean;
		/** Stores the text; returns why it can't, or nothing when stored. */
		change: (text: string) => string | void;
		/** Whether this field holds focus or unsaved text (its section keeps it on screen). */
		onediting?: (editing: boolean) => void;
	} = $props();
	const id = $props.id();

	let focused = $state(false);
	const draft = $derived(shown(current ?? idle, value));
	const error = $derived(current?.error);
	$effect(() => onediting?.(focused || current?.dirty != null));
	function input(e: Event & { currentTarget: HTMLTextAreaElement }) {
		const text = multiline ? e.currentTarget.value : e.currentTarget.value.replace(/[\r\n]+/g, ' ');
		current = typed(text, value);
	}
	function save() {
		const result = commit(current ?? idle, change);
		current = result.draft;
		return result.ok;
	}
	function key(e: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) {
		if (e.isComposing) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			current = idle;
			e.currentTarget.blur();
		} else if (e.key === 'Enter' && (!multiline || !e.shiftKey)) {
			e.preventDefault();
			if (save()) e.currentTarget.blur();
		}
	}
</script>

<span class="wrap" class:invalid={!!error}>
	<span class="field" class:empty={!draft}>
		<span aria-hidden="true">{draft || placeholder}&#8203;</span>
		<textarea
			rows="1"
			aria-label={label}
			{maxlength}
			{placeholder}
			value={draft}
			spellcheck="true"
			aria-describedby={error ? id : undefined}
			aria-invalid={error ? 'true' : undefined}
			oninput={input}
			onkeydown={key}
			onfocus={() => (focused = true)}
			onblur={() => {
				focused = false;
				save();
			}}></textarea>
	</span>
	{#if error}<span class="error" role="alert" {id}>{error}</span>{/if}
</span>

<style>
	.field {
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
	textarea {
		position: absolute;
		inset: 0;
		appearance: none;
		border: 0;
		box-shadow: none;
		padding: 0;
		margin: 0;
		font: inherit;
		color: inherit;
		letter-spacing: inherit;
		line-height: inherit;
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
	textarea::placeholder {
		color: inherit;
		opacity: 0.5;
	}
	textarea:hover {
		background: color-mix(in srgb, currentColor 6%, transparent);
	}
	.wrap {
		display: grid;
		min-width: 0;
	}
	.error {
		font: 500 0.75rem/1.3 var(--theme-font-body, system-ui);
		margin-top: 0.3rem;
	}
	.invalid textarea {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
	textarea:focus {
		outline: 1px solid currentColor;
		outline-offset: 2px;
	}
</style>
