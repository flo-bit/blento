<script lang="ts">
	import { untrack } from 'svelte';
	import type { SettingsComponentProps } from '../types';
	import Input from '#lib/components/ui/Input.svelte';
	import { toast } from '#lib/components/ui/toast.ts';
	import { CardDefinitionsByType } from '..';
	import SettingsField from './SettingsField.svelte';

	let { item = $bindable() }: SettingsComponentProps = $props();

	const cardDef = $derived(CardDefinitionsByType[item.cardType]);
	const cfg = $derived(cardDef?.source ?? {});

	let urlInput = $state(
		untrack(
			() =>
				CardDefinitionsByType[item.cardType]?.source?.currentUrl?.(item) ?? item.cardData.href ?? ''
		)
	);

	// Leaving the field untouched must not run the card's link handler again.
	let applied = untrack(() => urlInput.trim());

	function apply() {
		const url = urlInput.trim();
		if (!url || url === applied) return;
		applied = url;

		const def = CardDefinitionsByType[item.cardType];
		// Parse handlers tend to reset the card size — keep the user's current size.
		const size = { w: item.w, h: item.h, mobileW: item.mobileW, mobileH: item.mobileH };

		const ok = def?.source?.apply
			? def.source.apply(url, item)
			: Boolean(def?.onUrlHandler?.(url, item));

		item.w = size.w;
		item.h = size.h;
		item.mobileW = size.mobileW;
		item.mobileH = size.mobileH;

		if (!ok) {
			toast.error(def?.source?.errorMessage ?? "Couldn't recognize that link");
		}
	}
</script>

<SettingsField label={cfg.label ?? 'URL'}>
	<Input
		type="url"
		spellcheck={false}
		bind:value={urlInput}
		placeholder={cfg.placeholder ?? 'Paste a link'}
		onblur={apply}
		onkeydown={(event) => {
			if (event.code === 'Enter') {
				event.preventDefault();
				apply();
			}
		}}
	/>
</SettingsField>
