<script lang="ts">
	import { Subheading } from '@atmo-dev/kit';
	import Choices from '#lib/components/ui/Choices.svelte';
	import type { WebsiteData } from '#lib/types.ts';

	let { data = $bindable() }: { data: WebsiteData } = $props();

	type LayoutMode = NonNullable<WebsiteData['publication']['preferences']>['layoutMode'];

	type LayoutOption = {
		key: string;
		value: LayoutMode;
		label: string;
		description: string;
	};

	const options: LayoutOption[] = [
		{
			key: 'automatic',
			value: undefined,
			label: 'Automatic',
			description: 'In sync until you edit both separately.'
		},
		{
			key: 'desktop-leads',
			value: 'desktop-leads',
			label: 'Desktop drives mobile',
			description: 'Desktop edits update mobile. Mobile edits stay on mobile.'
		},
		{
			key: 'mobile-leads',
			value: 'mobile-leads',
			label: 'Mobile drives desktop',
			description: 'Mobile edits update desktop. Desktop edits stay on desktop.'
		},
		{
			key: 'independent',
			value: 'independent',
			label: 'Independent',
			description: 'Each layout is edited on its own.'
		}
	];

	let selected = $derived(data.publication.preferences?.layoutMode ?? 'automatic');

	function selectOption(option: LayoutOption) {
		data.publication.preferences ??= {};
		data.publication.preferences.layoutMode = option.value;
		data = { ...data };
	}
</script>

<Subheading level={3}>Desktop and mobile</Subheading>
<p class="text-base-600 dark:text-base-400 mt-1 text-sm">How the two layouts follow each other.</p>

<Choices
	class="mt-4"
	label="Layout sync"
	options={options.map(({ key, label, description }) => ({ value: key, label, description }))}
	value={options.find((option) => option.value === (selected ?? undefined))?.key ?? 'automatic'}
	onchange={(key) => selectOption(options.find((option) => option.key === key)!)}
/>
