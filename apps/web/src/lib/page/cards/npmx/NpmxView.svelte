<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeHref } from '../../safe.ts';
	import AppExample from '../apps/AppExample.svelte';
	import Pager from '../fit/Pager.svelte';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import RelativeTime from '../../components/RelativeTime.svelte';

	// `data.loaded`: the owner's liked packages; in the browser only when the render had none.
	// The card pages through whole rows. A row always has the package's name and when it was
	// liked; the registry's version, description and downloads show where the page has them.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const guest = did === 'did:example:atmo-guest';
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.npmxLikes(nodeFor('npmxLikes', settings, did), sources),
		() => guest || !!data?.loaded
	);
	interface NpmxLike {
		uri: string;
		value: { subjectRef?: string; createdAt?: string };
		package?: { version?: string; description?: string; weeklyDownloads?: number };
	}

	const feed = $derived((data?.loaded ?? live.value) as NpmxLike[] | undefined);
	const likes = $derived(
		(feed ?? []).flatMap((like) => {
			const name = loads.npmPackage(like.value?.subjectRef);
			if (!name) return [];
			const at = Date.parse(like.value.createdAt ?? '');
			return [
				{ uri: like.uri, name, at: Number.isNaN(at) ? undefined : at, details: like.package }
			];
		})
	);
	const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
	const muted = 'text-base-500 dark:text-base-400 accent:text-accent-950/70';
</script>

<div class={['likes h-full', settings.look === 'shelf' && 'shelf', settings.label && 'pt-8']}>
	{#if likes.length}
		<Pager label="Liked packages">
			{#each likes as like (like.uri)}
				<div class="item" role="listitem">
					<a
						class="row focus-visible:outline-accent-500 focus-visible:outline-2 focus-visible:-outline-offset-2"
						href={safeHref(`https://npmx.dev/package/${like.name}`)}
						target="_blank"
						rel="noopener noreferrer"
					>
						<span class="name text-accent-700 dark:text-accent-300 accent:text-accent-950">
							{like.name}
						</span>
						{#if like.at}
							<span class={['when', muted]}><RelativeTime date={like.at} locale="en-US" /></span>
						{/if}
						{#if like.details?.description}
							<span class="about">{like.details.description}</span>
						{/if}
						{#if like.details?.version || like.details?.weeklyDownloads !== undefined}
							<span class={['facts', muted]}>
								{#if like.details.version}<span>v{like.details.version}</span>{/if}
								{#if like.details.weeklyDownloads !== undefined}
									<span>{compact.format(like.details.weeklyDownloads)} a week</span>
								{/if}
							</span>
						{/if}
					</a>
				</div>
			{/each}
		</Pager>
	{:else if editing && (feed?.length === 0 || (guest && !feed))}
		<AppExample hint="Like packages on npmx">
			<div class="absolute inset-0 flex flex-col justify-center gap-2 overflow-hidden text-left">
				{#each ['svelte', 'vite', 'typescript'].slice(0, settings.look === 'shelf' ? 1 : 3) as name, index (name)}
					<div class="flex items-center justify-between gap-1 text-xs">
						<span class="name truncate">{name}</span><span>{index + 1}d</span>
					</div>
					{#if settings.look === 'shelf'}<span class="truncate text-xs">
							Web application framework
						</span>{/if}
				{/each}
			</div>
		</AppExample>
	{:else if feed || guest}
		<div class={['flex h-full items-center justify-center p-4 text-center text-sm', muted]}>
			{feed?.length ? 'Likes unavailable' : 'No liked packages yet'}
		</div>
	{:else}
		<LiveStatus pending={live.pending} loading="Loading likes…" unavailable="Likes unavailable" />
	{/if}
</div>

<style>
	.likes {
		--pager-row: 2.75rem;
		--pager-pad: 0.5rem;
	}
	.shelf {
		--pager-row: 5.75rem;
	}
	.item {
		container: like / size;
		display: flex;
		min-width: 0;
		min-height: 0;
	}
	.row {
		display: grid;
		flex: 1;
		grid-template: 'name when' auto 'about about' auto 'facts facts' auto / minmax(0, 1fr) auto;
		gap: 0.125rem 0.75rem;
		align-content: center;
		min-width: 0;
		padding-inline: 1rem;
		color: inherit;
		text-decoration: none;
	}
	.row:is(:hover, :focus-visible) .name {
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
	.name {
		grid-area: name;
		overflow: hidden;
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.375rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.when {
		grid-area: when;
		align-self: center;
		font-size: 0.75rem;
	}
	.about,
	.facts {
		display: none;
		font-size: 0.75rem;
		line-height: 1.125rem;
	}
	.about {
		grid-area: about;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 1;
		line-clamp: 1;
	}
	.facts {
		grid-area: facts;
		gap: 0.625rem;
		font-variant-numeric: tabular-nums;
	}
	/* A row tall enough shows what the registry said. */
	@container like (height >= 4.25rem) {
		.facts {
			display: flex;
		}
	}
	@container like (height >= 5.5rem) {
		.about {
			display: -webkit-box;
		}
	}
	@container like (height >= 6.75rem) {
		.about {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
	}
	@container like (width < 12rem) {
		.row {
			padding-inline: 0.75rem;
		}
		.when {
			display: none;
		}
	}
</style>
