<script lang="ts">
	import { Textarea } from '@atmo-dev/kit';
	import type { HTMLTextareaAttributes } from 'svelte/elements';

	// Kit's Textarea, for fields of a record: see ./Input.svelte.
	let {
		value = $bindable(),
		ref = $bindable(null),
		...rest
	}: Omit<HTMLTextareaAttributes, 'value'> & {
		value?: string | null;
		ref?: HTMLTextAreaElement | null;
	} = $props();
</script>

<Textarea bind:value={() => value ?? '', (next) => (value = next)} bind:ref {...rest} />
