<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Leaf } from '#lib/page/types.ts';
	import type { SplitSide } from '#lib/page/split.ts';
	import Row from '#lib/atmo/view/Row.svelte';
	import ListSurface from '#lib/atmo/view/ListSurface.svelte';
	import { getPageHost } from '#lib/page/context.ts';
	import { cellStyle, imageSrc, safeHref, safeSrc } from '#lib/page/safe.ts';
	import { readFrame, frameStyle } from '#lib/page/image-frame.ts';
	import type { ViewProps } from '../types.ts';
	import { appearance, buttonLeaf, groups, href, photoLeaf, string, text } from './story.ts';
	import { getCoverLinks } from './cover-links.ts';
	import Entries from './Entries.svelte';
	import ActionLabel from './ActionLabel.svelte';

	let {
		kind,
		isMobile,
		items,
		options,
		field,
		actions,
		photoControl,
		divider,
		card,
		tools
	}: ViewProps & {
		field?: Snippet<[number, number, string, string, string]>;
		actions?: Snippet<[number, Leaf[]]>;
		photoControl?: Snippet<[boolean]>;
		divider?: Snippet;
		card?: Snippet<[SplitSide]>;
		tools?: Snippet<[number]>;
	} = $props();
	const host = getPageHost();
	const hero = $derived(kind === 'hero');
	const look = $derived(appearance(options, hero));
	const first = $derived(
		!hero && look.photoWidth
			? look.side === 'left'
				? look.photoWidth
				: 100 - look.photoWidth
			: undefined
	);
	const mediaCard = $derived(
		kind === 'split' ? items.find((item) => item.splitSide === 'media') : undefined
	);
	const copyCard = $derived(
		kind === 'split' ? items.find((item) => item.splitSide === 'copy') : undefined
	);
	const story = $derived(kind === 'split' ? items.filter((item) => !item.splitSide) : items);
	const photo = $derived(story.find(photoLeaf));
	const data = $derived(photo?.item.cardData);
	const src = $derived(
		photo?.body.kind === 'image' ? safeSrc(photo.body.src) : imageSrc(data?.image, host)
	);
	const coverLinks = getCoverLinks();
	const cover = $derived(
		kind === 'split' && !field && !photoControl && photo && src ? coverLinks?.(photo.id) : undefined
	);
	function followCover(event: MouseEvent) {
		if (!cover?.open || event.defaultPrevented || event.button) return;
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		cover.open();
	}
	const phone = $derived(look.phoneFrame);
	const crop = $derived(
		frameStyle(isMobile && phone ? phone : readFrame({ imageFrame: data?.imageFrame }))
	);
	const alt = $derived(photo?.body.kind === 'image' ? string(photo.body.alt) : string(data?.alt));
	const fields = $derived(story.filter((i) => !photoLeaf(i) && !buttonLeaf(i)));
	const buttons = $derived(story.filter(buttonLeaf));
	const alignment = ['left', 'center', 'right'];
	const placement = ['start', 'center', 'end'];
	const position = $derived(isMobile ? (look.phonePosition ?? look.position) : look.position);
	const mobile = $derived(look.phonePosition);
	const rows = $derived(groups(items, kind === 'timeline' ? 3 : 2, buttonLeaf));
</script>

{#snippet sideCard(side: SplitSide, leaf: Leaf)}
	<div class="split-slot" data-split-side={side}>
		{#if card}
			{@render card(side)}
		{:else}
			<ListSurface {leaf}><Row {leaf} section={{ kind: 'links' }} /></ListSurface>
		{/if}
	</div>
{/snippet}

{#snippet picture()}
	{#if src}
		<div class="absolute inset-0" data-node={field ? photo?.id : undefined}>
			<div class="card-inner absolute inset-0">
				<img
					class={['absolute inset-0 h-full w-full object-cover', crop && 'atmo-framed-image']}
					class:phone-crop={!!phone}
					style={cellStyle({
						...crop,
						...(phone && {
							'--phone-x': `${phone.x / 10}%`,
							'--phone-y': `${phone.y / 10}%`,
							'--phone-scale': phone.zoom / 100
						})
					})}
					{src}
					alt={hero ? '' : alt}
				/>
			</div>
		</div>
	{/if}
	{#if photoControl || cover}
		{#if cover}
			<a class="project-cover" href={cover.href} onclick={followCover}>
				<span class="project-caption">{cover.title}</span>
			</a>
		{:else}
			{@render photoControl?.(!!src)}
		{/if}
	{/if}
{/snippet}

{#snippet links(index: number, list: Leaf[])}
	{#if actions}{@render actions(index, list)}
	{:else}
		{#each list as link, i (link.id)}
			{#if safeHref(href(link)) && text(link).trim()}
				<a
					class={[
						'story-action',
						kind === 'timeline' ? 'story-link' : i === 0 ? 'story-primary' : 'story-secondary'
					]}
					href={safeHref(href(link))}
				>
					<ActionLabel {link} timeline={kind === 'timeline'} />
				</a>
			{/if}
		{/each}
	{/if}
{/snippet}

{#if kind === 'accordion' || kind === 'timeline'}
	<Entries {rows} timeline={kind === 'timeline'} {look} {field} {links} {tools} />
{:else if field || mediaCard || copyCard || src || fields.some( (item) => text(item).trim() ) || buttons.some((item) => safeHref(href(item)) && text(item).trim())}
	<div class="story-frame" data-story={kind}>
		<div
			class={['story-feature', hero ? 'hero' : 'split', hero && src ? 'photo' : look.tone]}
			data-height={look.height}
			data-ink={look.ink}
			data-side={look.side}
			data-order={look.order}
			data-proportion={look.proportion}
			data-placement={placement[Math.floor(position / 3)]}
			data-phone-position={mobile}
			style:--phone-placement={mobile === undefined ? undefined : placement[Math.floor(mobile / 3)]}
			style:--phone-align={mobile === undefined ? undefined : alignment[mobile % 3]}
			style:--phone-axis={mobile === undefined ? undefined : placement[mobile % 3]}
			style:--first={first ? `${first}fr` : undefined}
			style:--last={first ? `${100 - first}fr` : undefined}
			class:withMedia={!!src || !!mediaCard || !!photoControl}
		>
			{#if hero}
				{@render picture()}
				{#if src}<div class="wash" style={cellStyle({ opacity: look.overlay / 100 })}></div>{/if}
			{:else if mediaCard}
				{@render sideCard('media', mediaCard)}
			{:else if src || photoControl}
				<div class="media" data-split-side="media" data-shape={look.shape}>
					{@render picture()}
				</div>
			{/if}
			{#if !hero && divider}<div class="divider">{@render divider()}</div>{/if}
			{#if copyCard}
				{@render sideCard('copy', copyCard)}
			{:else}
				<div
					class="copy"
					data-split-side={hero ? undefined : 'copy'}
					data-align={alignment[position % 3]}
				>
					{#if field || text(fields[0]).trim()}
						<h2>
							{#if field}{@render field(
									0,
									0,
									text(fields[0]),
									hero ? 'Hero title' : 'Split title',
									hero ? 'Your headline' : 'Tell your story'
								)}{:else}{text(fields[0])}{/if}
						</h2>
					{/if}
					{#if field || text(fields[1]).trim()}
						<p>
							{#if field}{@render field(
									0,
									1,
									text(fields[1]),
									'Description',
									hero ? 'Add a short introduction…' : 'Add a description…'
								)}{:else}{text(fields[1])}{/if}
						</p>
					{/if}
					{#if (actions && !(hero && isMobile)) || buttons.length}<div
							class="actions"
							class:empty-split={!hero && !buttons.length}
						>
							{@render links(0, buttons)}
						</div>{/if}
				</div>
			{/if}
		</div>
	</div>
{/if}

<style>
	.story-frame {
		container-type: inline-size;
	}
	.story-feature {
		isolation: isolate;
		position: relative;
		display: grid;
		align-items: center;
		overflow: hidden;
		border-radius: 1.35rem;
		--space: clamp(1.3rem, 6cqw, 5rem);
		--primary: var(--accent-700);
		--on-primary: white;
	}
	:global(.section-frame[data-width='full']:not([data-corners='round'])) .story-feature,
	:global(.section-frame[data-corners='square']) .story-feature {
		border-radius: 0;
	}
	.story-feature.accent {
		background: var(--accent-700);
		color: white;
		--primary: white;
		--on-primary: var(--accent-900);
	}
	.gradient {
		background:
			radial-gradient(ellipse at 98% -10%, var(--accent-200), transparent 63%),
			radial-gradient(ellipse at 0% 100%, var(--accent-300), transparent 70%), var(--accent-50);
		color: var(--accent-950);
		--primary: var(--accent-950);
	}
	.hero {
		min-height: clamp(21rem, 51cqw, 42rem);
		padding: var(--space);
		grid-template-columns: minmax(0, 1fr);
	}
	.hero[data-height='compact'] {
		min-height: 0;
		padding: clamp(1.5rem, 4cqw, 3rem);
	}
	.hero[data-height='tall'] {
		min-height: clamp(30rem, 75cqw, 62rem);
	}
	.hero[data-height='viewport'] {
		min-height: 100svh;
	}
	.hero:has(:global(.phone-position)) {
		padding-top: max(3.35rem, var(--space));
	}
	.hero[data-height='compact']:has(:global(.phone-position)) {
		min-height: 9.5rem;
	}
	.hero.photo {
		color: white;
		--primary: white;
		--on-primary: #18181b;
		background: #27272a;
	}
	.hero.photo[data-ink='dark'] {
		color: #18181b;
		--primary: #18181b;
		--on-primary: white;
		background: #eee;
	}
	.wash {
		position: absolute;
		inset: 0;
		background: #09090b;
		pointer-events: none;
	}
	[data-ink='dark'] .wash {
		background: white;
	}
	.split {
		--split-gap: clamp(1.4rem, 5cqw, 4rem);
		gap: var(--split-gap);
		grid-template-columns: minmax(0, 1fr);
	}
	.split:not(.clear) {
		padding: clamp(1.25rem, 4cqw, 3rem);
	}
	.split.clear {
		border-radius: 0;
		overflow: visible;
	}
	.split-slot {
		position: relative;
		min-width: 0;
		width: 100%;
		overflow-wrap: anywhere;
	}
	.media {
		position: relative;
		overflow: hidden;
		border-radius: 1.1rem;
		aspect-ratio: 1;
		width: 100%;
		background: color-mix(in srgb, currentColor 6%, transparent);
	}
	:global(.section-frame[data-corners='square']) .media {
		border-radius: 0;
	}
	:global(.section-frame[data-corners='round']) .media {
		border-radius: 1.35rem;
	}
	.media[data-shape='portrait'] {
		aspect-ratio: 4/5;
	}
	.media[data-shape='landscape'] {
		aspect-ratio: 4/3;
	}
	.copy {
		display: flex;
		flex-direction: column;
		position: relative;
		min-width: 0;
		gap: clamp(0.85rem, 2cqw, 1.35rem);
		overflow-wrap: anywhere;
		white-space: pre-wrap;
		align-items: flex-start;
	}
	[data-placement='start'] .copy {
		align-self: start;
	}
	[data-placement='end'] .copy {
		align-self: end;
	}
	.copy[data-align='center'] {
		text-align: center;
		align-items: center;
	}
	.copy[data-align='right'] {
		text-align: right;
		align-items: flex-end;
	}
	h2,
	p {
		width: 100%;
		margin: 0;
	}
	h2 {
		font-family: var(--theme-font-heading, inherit);
		max-width: 20ch;
		font-size: clamp(2rem, 4.7cqw, 4.75rem);
		letter-spacing: -0.043em;
		font-weight: 700;
		line-height: 1.09;
		text-wrap: balance;
	}
	.hero h2 {
		font-size: clamp(2.2rem, 7.7cqw, 7.25rem);
	}
	.hero[data-height='compact'] h2 {
		font-size: clamp(1.65rem, 4.5cqw, 3.8rem);
	}
	p {
		max-width: 50ch;
		font-size: clamp(1rem, 2.1cqw, 1.35rem);
		line-height: 1.5;
		opacity: 0.88;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
		align-items: center;
		margin-top: 0.4rem;
		max-width: 100%;
	}
	[data-align='center'] .actions {
		justify-content: center;
	}
	[data-align='right'] .actions {
		justify-content: end;
	}
	/* The empty action is an editing affordance, not content: it hangs below the copy
	   without taking room, so the text sits where Preview puts it. */
	.actions.empty-split {
		position: absolute;
		top: 100%;
		left: 0;
		z-index: 1;
		margin-top: 0.35rem;
	}
	[data-align='center'] .actions.empty-split {
		right: 0;
	}
	[data-align='right'] .actions.empty-split {
		left: auto;
		right: 0;
	}
	/* A stored page starts without viewport data. Apply the same phone values
	   before hydration as after it, without overriding the editor device switch. */
	@media (width < 1024px) {
		:global([data-atmo-site]:not([data-atmo-site='editor'])) .phone-crop {
			object-position: var(--phone-x) var(--phone-y);
			transform-origin: var(--phone-x) var(--phone-y);
			transform: scale(var(--phone-scale));
		}
		:global([data-atmo-site]:not([data-atmo-site='editor'])) [data-phone-position] .copy {
			align-self: var(--phone-placement);
			text-align: var(--phone-align);
			align-items: var(--phone-axis);
		}
		:global([data-atmo-site]:not([data-atmo-site='editor'])) [data-phone-position] .actions {
			justify-content: var(--phone-axis);
		}
	}
	.story-action,
	.actions :global(.story-action) {
		display: inline-block;
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.3;
		letter-spacing: -0.01em;
		overflow-wrap: anywhere;
		max-width: 100%;
		cursor: pointer;
	}
	.story-primary,
	.story-secondary,
	.actions :global(.story-primary),
	.actions :global(.story-secondary) {
		padding: 0.82em 1.4em;
		border-radius: 999px;
		text-align: center;
	}
	.story-primary,
	.actions :global(.story-primary) {
		background: var(--primary);
		color: var(--on-primary);
	}
	.story-secondary,
	.actions :global(.story-secondary) {
		box-shadow: inset 0 0 0 1.5px currentColor;
	}
	.story-link {
		text-decoration: underline;
		text-underline-offset: 0.25em;
	}
	.story-action:hover,
	.actions :global(.story-action:hover) {
		opacity: 0.82;
	}
	.divider {
		position: absolute;
		grid-column: 1 / 2;
		top: min(50%, 10rem);
		right: calc(var(--split-gap) / -2);
		z-index: 2;
	}
	.split:has(:global(.reposition)) .divider {
		display: none;
	}
	@container (width < 36rem) {
		.divider {
			display: none;
		}
		.split[data-order='text'] [data-split-side='media'] {
			order: 1;
		}
	}
	@container (width >= 36rem) {
		.split.withMedia {
			grid-template-columns: minmax(0, var(--first, 1fr)) minmax(0, var(--last, 1fr));
		}
		.split[data-side='right'] [data-split-side='media'] {
			order: 1;
		}
		.split[data-proportion='small'][data-side='left'],
		.split[data-proportion='large'][data-side='right'] {
			--last: 1.6fr;
		}
		.split[data-proportion='large'][data-side='left'],
		.split[data-proportion='small'][data-side='right'] {
			--first: 1.6fr;
		}
	}
</style>
