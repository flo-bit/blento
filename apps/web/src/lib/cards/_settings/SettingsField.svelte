<script lang="ts" module>
	import { getContext, onDestroy, onMount, setContext, type Snippet } from 'svelte';

	type Field = { id: string; claimed: boolean };
	const key = Symbol('settings-field');

	/**
	 * The id that the field's label points at, for the first input inside a `SettingsField`
	 * (`Input` and `Textarea` in `#lib/components/ui` take it on their own).
	 */
	export function settingsFieldId(): string | undefined {
		const field = getContext<Field | undefined>(key);
		if (!field || field.claimed) return undefined;
		field.claimed = true;
		onDestroy(() => (field.claimed = false));
		return field.id;
	}
</script>

<script lang="ts">
	import { Label } from '@atmo-dev/kit';

	let {
		label,
		description,
		children
	}: {
		label?: string;
		description?: string;
		children: Snippet;
	} = $props();

	const id = $props.id();
	const field: Field = { id: `${id}-control`, claimed: false };
	setContext(key, field);

	// Children have claimed the id by the time this runs.
	let hasControl = $state(true);
	onMount(() => {
		hasControl = field.claimed;
	});
</script>

<!-- Without an input to point at (toggles, pickers), the label names the whole field instead. -->
<div
	class="flex flex-col gap-1.5"
	role={label && !hasControl ? 'group' : undefined}
	aria-labelledby={label && !hasControl ? `${id}-label` : undefined}
>
	{#if label}
		<Label id={`${id}-label`} for={hasControl ? field.id : undefined}>{label}</Label>
	{/if}
	{@render children()}
	{#if description}
		<p class="text-base-600 dark:text-base-400 text-xs">{description}</p>
	{/if}
</div>
