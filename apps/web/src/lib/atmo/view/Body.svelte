<script lang="ts">
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import CardView from '#lib/page/cards/CardView.svelte';
	import { cellStyle } from '#lib/page/safe.ts';
	import { frameStyle } from '#lib/page/image-frame.ts';
	import SocialIcons from '#lib/page/cards/bigsocial/SocialIcons.svelte';
	import { openImageViewer } from '#lib/components/image-viewer/imageViewer.svelte.ts';
	import type { CardSection } from '#lib/page/sections.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import Document from './Document.svelte';
	import List from './List.svelte';
	import FeedEvents from './FeedEvents.svelte';
	import WebTile from './WebTile.svelte';

	// The inside of a card: an existing card component, or one of the few new bodies.
	let {
		leaf,
		editing = false,
		section = { kind: 'grid' }
	}: { leaf: Leaf; editing?: boolean; section?: CardSection } = $props();
	const body = $derived(leaf.body);
</script>

{#if body.kind === 'card'}
	<CardView
		{editing}
		{section}
		item={leaf.item}
		media={leaf.media}
		legacy={(type) => CardDefinitionsByType[type]?.contentComponent}
	/>
{:else if body.kind === 'image'}
	{#snippet image()}
		{@const crop = frameStyle(leaf.item.cardData.imageFrame)}
		<img
			class={[
				'absolute inset-0 h-full w-full',
				crop && 'atmo-framed-image',
				// An image card fills its cell, as before; a drawing is shown whole.
				body.kind === 'image' && body.zoom ? 'object-cover' : 'object-contain',
				body.kind === 'image' && body.invertInDark && 'accent:invert dark:invert'
			]}
			style={cellStyle(crop ?? {})}
			src={body.kind === 'image' ? body.src : ''}
			alt={body.kind === 'image' ? body.alt : ''}
		/>
	{/snippet}
	{#if body.zoom && body.src}
		<button
			type="button"
			class="absolute inset-0 h-full w-full cursor-zoom-in"
			onclick={() => body.kind === 'image' && openImageViewer(body.src)}
			aria-label="View image fullscreen"
		>
			{@render image()}
		</button>
	{:else}
		{@render image()}
	{/if}
{:else if body.kind === 'list'}
	<div
		class={[
			body.postCarousel ? 'h-full overflow-hidden' : 'h-full overflow-y-auto p-6',
			leaf.item.cardData.label && (body.postCarousel ? 'pt-8' : 'pt-12')
		]}
	>
		{#if body.events}
			<FeedEvents entries={body.entries} events={body.events} view={body.view} />
		{:else}
			<List
				entries={body.entries}
				view={body.view}
				writing={body.writing}
				photoLimit={body.photoLimit}
				carousel={body.postCarousel}
				fill
			/>
		{/if}
	</div>
{:else if body.kind === 'document'}
	<div class="h-full overflow-y-auto p-6">
		<Document document={body.document} />
	</div>
{:else if body.kind === 'social'}
	<SocialIcons group={body.group} />
{:else if body.kind === 'webtile'}
	{#key `${body.pointer.uri}:${body.pointer.cid ?? ''}`}<WebTile
			pointer={body.pointer}
			title={body.title}
			id={leaf.id}
			{editing}
		/>{/key}
{:else}
	<div class="flex h-full flex-col justify-center gap-1 p-4">
		<div class="text-base-900 dark:text-base-50 text-lg font-bold">{body.title}</div>
		{#if body.description}
			<div class="text-base-600 dark:text-base-400 accent:text-base-800 text-sm">
				{body.description}
			</div>
		{/if}
	</div>
{/if}
