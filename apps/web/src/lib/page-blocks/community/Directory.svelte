<script lang="ts">
	import { getPageHost } from '#lib/page/context.ts';
	import { cellStyle, safeHref, imageSrc } from '#lib/page/safe.ts';
	import { frameStyle } from '#lib/page/image-frame.ts';
	import type { Snippet } from 'svelte';
	import type { ViewProps } from '../types.ts';
	import { site, design, designs, string, type Site } from './model.ts';
	import Badge from './Badge.svelte';
	import Inline from './Inline.svelte';
	import { Icon } from '@atmo-dev/kit';
	import { Ellipsis } from '@sketchyicons/svelte';
	let {
		kind,
		items,
		options,
		edit,
		cropControl,
		controls
	}: Pick<ViewProps, 'kind' | 'items' | 'options'> & {
		cropControl?: Snippet<[Site]>;
		controls?: Snippet<[Site, number]>;
		edit?: {
			open: (id: string) => void;
			rename: (title: string) => void;
			update: (site: Site, field: 'title' | 'description', value: string) => void;
		};
	} = $props();
	const host = getPageHost();
	const sites = $derived(items.flatMap((item, i) => site(item, i) ?? []));
	const ring = $derived(kind === 'webring');
	const style = $derived(
		kind === 'buttons' ? 'badges' : ring ? 'list' : string(options.layout) || 'blog'
	);
	const random = $derived(
		sites.length > 1 && (ring || (kind === 'neighbors' && options.random !== false))
	);
	function shuffle(e: MouseEvent & { currentTarget: HTMLAnchorElement }) {
		const href = safeHref(sites[Math.floor(Math.random() * sites.length)]?.href);
		if (href) e.currentTarget.href = href;
	}
</script>

{#snippet picture(s: Site)}
	{@const src = imageSrc(s.image, host)}
	<span class="portrait" data-tint={s.index % 4}>
		{#if src}{@const crop = frameStyle(items[s.index]?.item.cardData.imageFrame)}<img
				alt=""
				{src}
				loading="lazy"
				class={['size-full object-cover', crop && 'atmo-framed-image']}
				style={cellStyle(crop ?? {})}
			/>{:else}{Array.from(s.name.replace(/^@/, '').trim())[0]?.toUpperCase()}{/if}
	</span>
{/snippet}
{#snippet contents(s: Site)}
	{#if style === 'badges'}<Badge
			d={design(designs(options.designs)[s.index], s.index)}
			label={s.name}
		/>
	{:else if style === 'list'}<span class="truncate">{s.name}</span>
	{:else}
		{@render picture(s)}
		<span class="caption">
			<strong>{s.name}</strong>
			{#if s.note && style !== 'avatars'}<span class="note">{s.note}</span>{/if}
		</span>
	{/if}
{/snippet}
{#if sites.length || (ring && edit)}
	<div class="directory" class:ring>
		{#if ring}
			<div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 py-2 text-sm">
				{#if !edit && sites.length > 1}<a
						href={safeHref(sites[sites.length - 1].href)}
						title={sites[sites.length - 1].name}
						rel="noopener noreferrer"
						target="_blank"
					>
						← Previous
					</a>{/if}
				<strong class="text-base wrap-anywhere">
					{#if edit}<Inline
							label="Ring name"
							placeholder="Webring"
							value={string(options.title).trim()}
							maxlength={90}
							change={edit.rename}
						/>{:else}{string(options.title).trim() || 'Webring'}{/if}
				</strong>
				{#if !edit}<a
						href={safeHref(sites[0].href)}
						title={sites[0].name}
						rel="noopener noreferrer"
						target="_blank"
					>
						Next →
					</a>{/if}
			</div>
		{/if}
		<div class="collection" data-layout={style} class:editable={!!edit}>
			{#each sites as s (s.id)}
				{@const tooltip = [s.name, s.note].filter(Boolean).join(' — ')}
				{#if edit}
					{@const badge =
						style === 'badges' ? design(designs(options.designs)[s.index], s.index) : undefined}
					{#snippet name()}
						<Inline
							label={kind === 'buttons'
								? 'Button label'
								: ring
									? 'Ring site name'
									: 'Neighbor name'}
							placeholder="Name"
							maxlength={kind === 'buttons' ? 22 : 90}
							value={s.name}
							{badge}
							change={(value) => edit?.update(s, 'title', value)}
						/>
					{/snippet}
					<div
						class="entry"
						data-site={s.id}
						style:cursor="auto"
						style:transform="none"
						style:outline="none"
						style:gap={badge ? '0.1rem' : undefined}
					>
						{#if badge || style === 'list'}
							{@render name()}
							<button
								type="button"
								class="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-current/10"
								aria-label="Edit {s.name}"
								onclick={() => edit?.open(s.id)}
							>
								<Icon img={Ellipsis} size={16} />
							</button>
						{:else}
							<div class="relative shrink-0" class:w-full={style === 'scraps'}>
								<button
									type="button"
									class="block w-full cursor-pointer outline-offset-2 hover:outline"
									aria-label="Edit {s.name}"
									onclick={() => edit?.open(s.id)}
								>
									{@render picture(s)}
								</button>
								{#if imageSrc(s.image, host)}{@render cropControl?.(s)}{/if}
							</div>
							<span class="caption w-full flex-1">
								<strong>{@render name()}</strong>
								{#if style !== 'avatars'}<span class="note">
										<Inline
											label="Note"
											placeholder="Add a note"
											maxlength={240}
											value={s.note}
											change={(value) => edit?.update(s, 'description', value)}
										/>
									</span>{/if}
							</span>
						{/if}
						{@render controls?.(s, sites.length)}
					</div>
				{:else}
					<a
						class="entry"
						href={safeHref(s.href)}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={style === 'badges' || style === 'avatars' ? tooltip : undefined}
						title={tooltip}
					>
						{@render contents(s)}
					</a>
				{/if}
			{/each}
		</div>
		{#if random && !edit}<div class="mt-3 text-center">
				<a
					class="shuffle"
					href={safeHref(sites[0].href)}
					onclick={shuffle}
					rel="noopener noreferrer"
					target="_blank"
				>
					⚄ {ring ? 'Random site' : 'Random neighbor'}
				</a>
			</div>{/if}
	</div>
{/if}

<style>
	.directory {
		container-type: inline-size;
		overflow-wrap: anywhere;
	}
	.collection {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		gap: 0.75rem;
	}
	.entry {
		display: flex;
		align-items: center;
		text-align: left;
		gap: 0.8rem;
		min-width: 0;
		cursor: pointer;
		color: inherit;
		text-decoration: none;
		padding: 0.25rem;
		border-radius: 0.65rem;
		transition: transform 0.16s ease;
	}
	.entry:hover strong,
	.ring a:hover {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.editable .entry:hover,
	.editable .entry:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 3px;
	}
	.portrait {
		display: grid;
		place-items: center;
		flex: none;
		width: 3rem;
		aspect-ratio: 1;
		overflow: hidden;
		border-radius: 50%;
		font:
			italic 600 1.5rem Georgia,
			serif;
		color: #482f6b;
		background: #e4d7fe;
	}
	.portrait img {
		min-height: 0;
	}
	.portrait[data-tint='1'] {
		background: #ffdfed;
		color: #812946;
	}
	.portrait[data-tint='2'] {
		background: #dce7ff;
		color: #293d86;
	}
	.portrait[data-tint='3'] {
		background: #ffe5c0;
		color: #7e4215;
	}
	.caption {
		display: grid;
		gap: 0.15rem;
		min-width: 0;
		font-size: 0.95rem;
		line-height: 1.28;
	}
	.note {
		opacity: 0.76;
		font-size: 0.875rem;
		white-space: pre-line;
	}
	[data-layout='avatars'],
	[data-layout='badges'],
	[data-layout='list'] {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.6rem;
	}
	[data-layout='avatars'] .entry {
		width: 4.7rem;
		align-self: start;
		flex-direction: column;
		text-align: center;
		gap: 0.4rem;
	}
	[data-layout='avatars'] .caption {
		font-size: 0.77rem;
		max-width: 100%;
	}
	[data-layout='avatars'] .portrait {
		width: 3.75rem;
	}
	[data-layout='badges'] .entry {
		padding: 0;
		border-radius: 0;
	}
	[data-layout='badges'] .entry:hover,
	[data-layout='avatars'] .entry:hover {
		transform: translateY(-3px);
	}
	[data-layout='scraps'] {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		padding: 0.9rem 0.35rem;
		gap: 1.1rem;
	}
	[data-layout='scraps'] .entry {
		width: min(10.5rem, calc(50% - 0.55rem));
		background: #fffaf0;
		color: #352f36;
		flex-direction: column;
		align-self: start;
		padding: 0.55rem 0.55rem 0.9rem;
		position: relative;
		text-align: center;
		border-radius: 2px;
		box-shadow: 0 2px 6px #0002;
		transform: rotate(-2deg);
	}
	[data-layout='scraps'] .entry:nth-child(even) {
		transform: rotate(2deg);
	}
	[data-layout='scraps'] .entry:hover {
		transform: rotate(0) scale(1.025);
		z-index: 1;
	}
	[data-layout='scraps'] .entry:after {
		content: '';
		position: absolute;
		top: -0.45rem;
		width: 38%;
		height: 1.1rem;
		background: #efcba4bb;
		transform: rotate(-4deg);
	}
	[data-layout='scraps'] .portrait {
		border-radius: 0;
		width: 100%;
		font-size: 3rem;
	}
	[data-layout='scraps'] .caption {
		font-family: Georgia, serif;
		font-style: italic;
		max-width: 100%;
	}
	.shuffle,
	[data-layout='list'] .entry {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		font-size: 0.82rem;
		padding: 0.38rem 0.8rem;
		border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
		border-radius: 2rem;
		color: inherit;
		text-decoration: none;
	}
	.shuffle:hover,
	[data-layout='list'] .entry:hover {
		background: color-mix(in srgb, currentColor 8%, transparent);
	}
	.ring {
		text-align: center;
		border-block: 1px solid color-mix(in srgb, currentColor 20%, transparent);
		padding: 0.6rem 0 1rem;
	}
	.ring .collection {
		margin-top: 0.5rem;
	}
	@media (prefers-reduced-motion: reduce) {
		.entry {
			transition: none;
		}
	}
</style>
