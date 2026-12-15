<script lang="ts">
	import { Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { childrenOf } from '@atmo-dev/kit/page-editor/core';
	import { AUTO, cardLooks, eligibleLooks, explicitLook, looksOf } from '#lib/page/look.ts';
	import { lookKey, SOCIAL_PRESET } from '#lib/page/social.ts';
	import { sections } from '#lib/page/sections.ts';
	import { kindOf } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { elements } from '../registry.ts';
	import LookPicker from './LookPicker.svelte';

	let { ed }: { ed: EditorState } = $props();
	let scope = $state<'page' | 'site'>('page');
	let selected = $state<string>();
	const cards = $derived(
		ed.content.flatMap((section) => {
			const grid = sections[kindOf(section)].view === 'grid';
			return childrenOf(section).flatMap((node) => {
				const cardType = ed.typeOf(node)?.cardType;
				const type = lookKey(node, cardType);
				return type && (grid || type === 'button' || cardType === 'bigsocial')
					? [{ type, node }]
					: [];
			});
		})
	);
	const types = $derived(
		elements
			.flatMap(({ type, name }) => {
				const id = type.type === SOCIAL_PRESET ? SOCIAL_PRESET : type.cardType;
				return looksOf(id).length
					? [{ id, name, used: cards.some((card) => card.type === id) }]
					: [];
			})
			.sort(
				(a, b) =>
					Number(b.used) - Number(a.used) || Number(b.id === 'button') - Number(a.id === 'button')
			)
	);
	const cardType = $derived(selected ?? types[0].id);
	const matching = $derived(cards.filter((card) => card.type === cardType));
	const overrides = $derived(
		matching.filter(({ node }) => explicitLook(node.style) !== undefined).length
	);
	const site = $derived(cardLooks(ed.doc.site.value.theme)[cardType]);
	const map = $derived(cardType === 'mapLocation');
	const value = $derived(
		scope === 'page' ? cardLooks(ed.page.value.theme)[cardType] : map ? site : (site ?? AUTO)
	);
	const all = $derived(looksOf(cardType));
	const siteName = $derived((all.find((choice) => choice.id === site) ?? all[0]).name);
	const choices = $derived.by(() => {
		if (cardType !== 'link') return all;
		const sources = [undefined, ...matching.map(({ node }) => ed.settingsOf(node).href)];
		const available = sources.flatMap((href) =>
			eligibleLooks(cardType, href).map((choice) => choice.id)
		);
		return all.filter((choice) => choice.id === value || available.includes(choice.id));
	});
</script>

<div class="mt-3 grid min-w-0 gap-3">
	<ToggleGroup
		aria-label="Default look scope"
		class="grid w-full grid-cols-2"
		bind:value={
			() => scope,
			(v) => {
				if (v === 'page' || v === 'site') scope = v;
			}
		}
	>
		<ToggleGroupItem value="page">This page</ToggleGroupItem>
		<ToggleGroupItem value="site">Whole site</ToggleGroupItem>
	</ToggleGroup>
	<Select
		aria-label="Card type"
		value={cardType}
		onchange={(event) => (selected = event.currentTarget.value)}
	>
		{#each types as type (type.id)}<option value={type.id}>{type.name}</option>{/each}
	</Select>
	<LookPicker
		{cardType}
		{choices}
		{value}
		inherit={scope === 'page'
			? map && site === undefined
				? 'Use site default'
				: `Use site default (${siteName})`
			: map
				? 'Use original map style'
				: undefined}
		onchange={(id) =>
			ed.setDefaultLook(scope, cardType, scope === 'site' && !map && id === AUTO ? undefined : id)}
	/>
	{#if map}
		<p class="text-base-600 dark:text-base-400 text-xs">
			New maps start in Watercolor. Older maps and Auto use Standard.
		</p>
	{/if}
	{#if cardType === 'link' && choices.length > eligibleLooks(cardType).length}
		<p class="text-base-600 dark:text-base-400 text-xs">
			Tangled looks only apply to matching links.
		</p>
	{/if}
	{#if scope === 'page' && matching.length}
		<p class="text-base-600 dark:text-base-400 text-xs">
			{matching.length - overrides} using defaults · {overrides} custom
		</p>
	{/if}
</div>
