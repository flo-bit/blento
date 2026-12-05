<script lang="ts">
	import { Input, type InputProps } from '@atmo-dev/kit';

	// Kit's Input, for fields of a record: a missing field (`undefined`) can be bound, which
	// Kit's own `value` (it defaults to '') refuses.
	let {
		value = $bindable(),
		ref = $bindable(null),
		...rest
	}: Omit<InputProps, 'value'> & { value?: string | number | null } = $props();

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

<Input bind:value={read, (next) => (value = next)} bind:ref {...rest} />
