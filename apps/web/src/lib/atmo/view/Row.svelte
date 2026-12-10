<script lang="ts">
	import { safeLinkHref } from '@atmo-dev/kit/urls';
	import { marked } from 'marked';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import { platformsData } from '#lib/cards/social/BigSocialCard/index.ts';
	import { buttonClass } from '#lib/page/components/Button.svelte';
	import Prose from '#lib/components/site/Prose.svelte';
	import { sanitize } from '#lib/page/sanitize.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import Body from './Body.svelte';
	import Document from './Document.svelte';
	import List from './List.svelte';

	// A leaf outside a grid: in a links column, or as a section of its own.
	let { leaf, compact = false }: { leaf: Leaf; compact?: boolean } = $props();

	const data = $derived(leaf.item.cardData);
	const type = $derived(leaf.body.kind === 'card' ? leaf.item.cardType : leaf.body.kind);
	const platform = $derived(platformsData[data.platform as string]);
	const vcard = $derived(
		type === 'vcard' ? `data:text/vcard;charset=utf-8,${encodeURIComponent(data.vcard)}` : undefined
	);
	const surface =
		'row-card bg-base-200/50 dark:bg-base-950/50 rounded-card hover:bg-base-200 dark:hover:bg-base-950 flex flex-col gap-1 px-5 py-4 transition-colors';
</script>

{#if leaf.body.kind === 'list'}
	<div id={leaf.id} style={leaf.style}>
		{#if data.label}
			<h2 class="text-base-900 dark:text-base-50 pb-4 text-lg font-semibold">{data.label}</h2>
		{/if}
		<List entries={leaf.body.entries} view={leaf.body.view} />
	</div>
{:else if leaf.body.kind === 'document'}
	<div id={leaf.id}><Document document={leaf.body.document} /></div>
{:else if type === 'text'}
	<Prose id={leaf.id} size="md">{@html sanitize(marked.parse(data.text ?? '') as string)}</Prose>
{:else if type === 'section'}
	<h2 id={leaf.id} class="text-base-900 dark:text-base-50 text-2xl font-semibold">{data.text}</h2>
{:else if type === 'button'}
	<a
		id={leaf.id}
		href={safeLinkHref(data.href || '#')}
		target="_blank"
		rel="noopener noreferrer"
		class={[buttonClass({ size: 'lg' }), 'row-button rounded-card w-full py-3']}
	>
		{data.text || 'Link'}
	</a>
{:else if type === 'bigsocial' && platform}
	<a
		id={leaf.id}
		href={safeLinkHref(data.href)}
		target="_blank"
		rel="noopener noreferrer"
		title={data.label ?? platform.title}
		class={[
			'flex items-center justify-center rounded-full [&_svg]:size-full [&_svg]:fill-white',
			compact ? 'size-11 p-3' : 'size-14 p-4'
		]}
		style="background-color: #{platform.hex}"
	>
		{@html platform.svg}
		<span class="sr-only">{data.label ?? platform.title}</span>
	</a>
{:else if type === 'link' || type === 'vcard'}
	<a
		id={leaf.id}
		href={vcard ?? safeLinkHref(data.href)}
		download={vcard ? 'contact.vcf' : undefined}
		target={vcard ? undefined : '_blank'}
		rel={vcard ? undefined : 'noopener noreferrer'}
		class={surface}
	>
		<span class="text-base-900 dark:text-base-50 font-semibold">
			{data.title ?? data.displayName ?? data.domain}
		</span>
		{#if data.description}
			<span class="text-base-600 dark:text-base-400 text-sm">{data.description}</span>
		{/if}
	</a>
{:else if type === 'fallback' && leaf.body.kind === 'fallback'}
	<div id={leaf.id} class={surface}>
		<span class="text-base-900 dark:text-base-50 font-semibold">{leaf.body.title}</span>
		{#if leaf.body.description}
			<span class="text-base-600 dark:text-base-400 text-sm">{leaf.body.description}</span>
		{/if}
	</div>
{:else}
	<!-- Any other card keeps its own look, in a box shaped like its grid cell. -->
	<div
		class="box relative w-full"
		style="aspect-ratio: {leaf.span?.wide[0] ?? 2} / {leaf.span?.wide[1] ?? 1}; {leaf.style ?? ''}"
	>
		<BaseCard item={leaf.item}>
			<Body {leaf} />
		</BaseCard>
	</div>
{/if}

<style>
	.box {
		container-name: card;
		container-type: size;
	}
</style>
