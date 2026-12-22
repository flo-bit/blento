<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { CardSection } from '#lib/page/sections.ts';
	import { imageSrc } from '#lib/page/safe.ts';
	import { getPageHost } from '#lib/page/context.ts';
	import BigSocialRow from '#lib/page/cards/bigsocial/BigSocialRow.svelte';
	import SocialIcons from '#lib/page/cards/bigsocial/SocialIcons.svelte';
	import { safeLinkHref } from '@atmo-dev/kit/urls';
	import ButtonView from '#lib/page/cards/button/ButtonView.svelte';
	import { marked } from 'marked';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import Prose from '#lib/components/site/Prose.svelte';
	import { sanitize } from '#lib/page/sanitize.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import Body from './Body.svelte';
	import { imageRatios, type ImageRatio } from '#lib/page/image-frame.ts';
	import TimeRow from './TimeRow.svelte';
	import { textAlignClasses, textSizeClasses } from '#lib/page/cards/text/styles.ts';
	import { textSizeClasses as headingSizes } from '#lib/page/cards/section/styles.ts';
	import Document from './Document.svelte';
	import List from './List.svelte';
	import FeedEvents from './FeedEvents.svelte';

	// A leaf outside a grid: in a links column, or as a section of its own.
	// Keep link anchors here: moving them drops this file's scoped CSS class from stored HTML.
	let {
		leaf,
		section,
		editing = false,
		caption
	}: {
		leaf: Leaf;
		section: CardSection;
		editing?: boolean;
		caption?: Snippet<[string]>;
	} = $props();
	const host = getPageHost();

	const data = $derived(leaf.item.cardData);
	const type = $derived(leaf.body.kind === 'card' ? leaf.item.cardType : leaf.body.kind);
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
		{#if leaf.body.events}
			<FeedEvents entries={leaf.body.entries} events={leaf.body.events} view={leaf.body.view} />
		{:else}
			<List
				entries={leaf.body.entries}
				view={leaf.body.view}
				writing={leaf.body.writing}
				photoLimit={leaf.body.photoLimit}
				carousel={leaf.body.postCarousel}
			/>
		{/if}
	</div>
{:else if leaf.body.kind === 'document'}
	<div id={leaf.id}><Document document={leaf.body.document} /></div>
{:else if type === 'text'}
	<Prose
		id={leaf.id}
		size="md"
		class={[
			textAlignClasses[data.textAlign],
			data.textSize ? textSizeClasses[data.textSize] : undefined
		]}
	>
		{@html sanitize(marked.parse(data.text ?? '') as string)}
	</Prose>
{:else if type === 'section'}
	<h2
		id={leaf.id}
		class={[
			'text-base-900 dark:text-base-50',
			headingSizes[data.textSize] ?? 'text-2xl',
			'font-semibold',
			textAlignClasses[data.textAlign]
		]}
	>
		{data.text}
	</h2>
{:else if type === 'button'}
	<ButtonView rowId={leaf.id} data={{ settings: data, color: leaf.item.color }} />
{:else if type === 'bigsocial'}
	<BigSocialRow item={leaf.item} {section} {editing} />
{:else if type === 'link' && data.article && data.look === 'editorial'}
	<div id={leaf.id} inert={editing}>
		<List
			writing
			view="featured"
			entries={[
				{
					kind: 'link',
					href: data.href,
					title: data.title || data.domain || data.href,
					description: data.description,
					image: imageSrc(data.image, host)
				}
			]}
		/>
	</div>
{:else if type === 'link' || type === 'vcard'}
	<a
		id={leaf.id}
		href={vcard ?? safeLinkHref(data.href)}
		download={vcard ? 'contact.vcf' : undefined}
		target={vcard ? undefined : '_blank'}
		rel={vcard ? undefined : 'noopener noreferrer'}
		class={[surface, type === 'link' && data.favicon && 'relative pl-16!']}
	>
		{#if type === 'link' && data.favicon}<img
				src={imageSrc(data.favicon, host)}
				alt=""
				class="absolute top-1/2 left-5 size-8 -translate-y-1/2 rounded-lg object-cover"
			/>{/if}
		<span class="text-base-900 dark:text-base-50 font-semibold wrap-anywhere">
			{data.title || data.displayName || data.domain || data.href || 'Contact'}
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
{:else if leaf.body.kind === 'social'}
	<div id={leaf.id}><SocialIcons group={leaf.body.group} row /></div>
{:else}
	<!-- Time rows keep the card surface but size to their content rather than a grid cell. -->
	{@const timer = type === 'clock' || type === 'countdown'}
	{@const photo = leaf.item.cardType === 'image'}
	{@const ratio =
		type === 'webtile'
			? 4 / 3
			: photo
				? imageRatios[(data.imageFrame?.ratio ?? 'original') as ImageRatio]
				: undefined}
	<!-- Without a fixed ratio, let the actual image size the row, including while its upload is pending. -->
	<div
		class={timer
			? undefined
			: photo && !ratio
				? 'natural-image-row relative w-full'
				: 'box relative w-full'}
		style={timer || (photo && !ratio)
			? leaf.style
			: `aspect-ratio: ${ratio ?? `${leaf.span?.wide[0] ?? 2} / ${leaf.span?.wide[1] ?? 1}`}; ${leaf.style ?? ''}`}
	>
		<BaseCard
			item={timer || editing
				? { ...leaf.item, cardData: { ...data, label: undefined } }
				: leaf.item}
		>
			{#if timer}
				<TimeRow
					clock={type === 'clock'}
					timezone={data.timezone}
					targetDate={data.targetDate}
					label={data.label}
					{caption}
				/>
			{:else}
				<Body {leaf} {section} {editing} />
			{/if}
		</BaseCard>
	</div>
{/if}

<style>
	.box {
		container-name: card;
		container-type: size;
	}
</style>
