<script lang="ts">
	import { settingsFieldId } from '#lib/cards/_settings/SettingsField.svelte';
	import { Textarea } from '@atmo-dev/kit';
	import type { HTMLTextareaAttributes } from 'svelte/elements';

	// Kit's Textarea, for fields of a record: see ./Input.svelte.
	let {
		id,
		value = $bindable(),
		ref = $bindable(null),
		...rest
	}: Omit<HTMLTextareaAttributes, 'value'> & {
		value?: string | null;
		ref?: HTMLTextAreaElement | null;
	} = $props();

	// Inside a settings field, the field's label names this input.
	const fieldId = settingsFieldId();

	// While a form is being removed its record can already be gone, and reading the bound field
	// then throws: an empty field is the right answer for the moment before it disappears.
	function read() {
		try {
			return value ?? '';
		} catch {
			return '';
		}
	}
</script>

<Textarea id={id ?? fieldId} bind:value={read, (next) => (value = next)} bind:ref {...rest} />
