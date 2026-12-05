<script lang="ts">
	import { Input, type InputProps } from '@atmo-dev/kit';

	// Kit's Input, for fields of a record: a missing field (`undefined`) can be bound, which
	// Kit's own `value` (it defaults to '') refuses.
	let {
		value = $bindable(),
		ref = $bindable(null),
		...rest
	}: Omit<InputProps, 'value'> & { value?: string | number | null } = $props();
</script>

<Input bind:value={() => value ?? '', (next) => (value = next)} bind:ref {...rest} />
