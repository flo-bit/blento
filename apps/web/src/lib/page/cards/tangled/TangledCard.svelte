<script lang="ts">
	import {
		TangledRepoCard,
		TangledRepoList,
		TangledIssueCard,
		TangledCommitCard,
		TangledCode
	} from '@atmo-dev/kit/tangled';
	import { platformSvg } from '../../platforms.ts';
	import { safeHref } from '../../safe.ts';
	import Pager from '../fit/Pager.svelte';
	import Activity from './Activity.svelte';
	import TicketHeatmap from './TicketHeatmap.svelte';
	import { parseCard, type TangledData } from './adapter.ts';

	// Only hydrated public data goes here. The page record holds the link, never the payload.
	let {
		data,
		url,
		activityView = 'commits'
	}: { data?: TangledData | null; url: string; activityView?: 'commits' | 'tickets' } = $props();
	const href = $derived(parseCard(url)?.url);
	const title = $derived(
		data?.kind === 'repos' || data?.kind === 'activity'
			? data.actor
			: data?.kind === 'repo'
				? (data.value.owner.handle ?? data.value.owner.did)
				: 'Tangled'
	);
	const flat =
		'h-full items-center rounded-none border-0 bg-transparent dark:bg-transparent text-inherit dark:text-inherit';
</script>

<div class="tangled">
	{#if href}
		<a
			class="brand"
			href={safeHref(href)}
			target="_blank"
			rel="noopener noreferrer"
			aria-label="Open {title} on Tangled"
		>
			<span class="size-5 shrink-0" aria-hidden="true">{@html platformSvg('tangled')}</span>
			<span class="truncate">{title}</span>
			{#if data?.kind === 'activity' && activityView === 'tickets'}
				<span class="ticket-label">Issues &amp; PRs opened</span>
			{/if}
		</a>
	{/if}
	{#if !data}
		<p class="m-auto text-sm" role="status">{data === null ? 'Unavailable' : 'Loading…'}</p>
	{:else if data.kind === 'activity'}
		{#if activityView === 'tickets'}
			{#key data}
				<TicketHeatmap activity={data.value} asOf={data.asOf} />
			{/key}
		{:else}
			<Activity activity={data.value} />
		{/if}
	{:else if data.kind === 'repos'}
		{#if data.value.length}
			<div class="repos">
				<Pager label="Tangled repositories">
					{#each data.value as repo (repo.did)}
						<div role="listitem" class="entry"><TangledRepoList repos={[repo]} /></div>
					{/each}
				</Pager>
			</div>
		{:else}
			<p class="m-auto text-sm">No public repositories</p>
		{/if}
	{:else if data.kind === 'repo'}
		<div class="showcase">
			<TangledRepoCard
				repo={data.value}
				owner={false}
				class="{flat} items-stretch justify-center"
			/>
		</div>
	{:else if data.kind === 'issue' || data.kind === 'pull'}
		<div class="ticket"><TangledIssueCard issue={data.value} class={flat} /></div>
	{:else if data.kind === 'commit'}
		<div class="ticket"><TangledCommitCard commit={data.value} class={flat} /></div>
	{:else if data.kind === 'snippet' || data.kind === 'file'}
		<div class="code">
			<TangledCode
				code={data.value.text}
				path={data.kind === 'snippet' ? data.value.name : data.value.path}
				start={data.kind === 'file' ? data.value.start : undefined}
				class="rounded-none border-0 bg-transparent dark:bg-transparent"
			/>
			{#if data.value.truncated}<p class="px-3 text-xs">Preview truncated</p>{/if}
		</div>
	{/if}
</div>

<style>
	.tangled {
		container: tangled / size;
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		--inset: 14px;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.8125rem;
		padding: var(--inset) var(--inset) 0;
		margin-bottom: 0.375rem;
	}
	.ticket-label {
		flex-shrink: 0;
		margin-left: auto;
		font-size: 0.75rem;
		font-weight: 600;
	}
	@container tangled (width < 300px) {
		.brand:has(.ticket-label) {
			flex-wrap: wrap;
			row-gap: 3px;
		}
		.brand:has(.ticket-label) .truncate {
			max-width: calc(100% - 28px);
		}
		.ticket-label {
			flex-basis: 100%;
		}
	}
	.brand :global(svg path) {
		fill: currentColor;
	}
	:global(.accent) .tangled :global(:is(article ul, .text-xs, .article-code span, svg)) {
		color: inherit;
	}
	.brand:hover {
		text-decoration: underline;
	}
	.brand:focus-visible,
	.ticket :global(a:focus-visible),
	.tangled :global(article:has(a:focus-visible)) {
		outline: 2px solid currentColor;
		outline-offset: -3px;
	}
	.repos,
	.showcase,
	.ticket,
	.code {
		flex: 1;
		min-height: 0;
	}
	.code {
		overflow: auto;
	}
	/* Highlighting adds spans after hydration. Keep the line box fixed. */
	.code :global(.article-code) {
		display: block;
	}
	.repos {
		--pager-row: min(105px, 100%);
		--pager-pad: 0 16px;
	}
	.entry {
		display: grid;
		align-items: center;
		min-height: 0;
	}
	.entry :global(article),
	.showcase :global(article) {
		padding: 0.25rem var(--inset);
		background: transparent;
		color: inherit;
		border: 0;
		gap: 0.375rem;
	}
	.tangled :global(article ul) {
		max-height: 1rem;
		overflow: hidden;
		gap: 0 0.75rem;
	}
	.tangled :global(article li) {
		max-width: 100%;
		overflow: hidden;
		white-space: nowrap;
	}
	.showcase :global(article a) {
		font-size: clamp(1.125rem, 6cqw, 1.75rem);
	}
	.ticket :global(a) {
		padding: 0 var(--inset) 0.5rem;
	}
	@container tangled (height < 205px) {
		.entry :global(article:has(> div p) > p),
		.showcase :global(article:has(> div p) > p) {
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
	}
	@container tangled (width < 255px) {
		.entry :global(article > p),
		.showcase :global(article > p) {
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
		.ticket :global(a > svg) {
			display: none;
		}
		.ticket :global(a > span > span:last-child) {
			max-height: 3.25rem;
			overflow: hidden;
		}
	}
	@container tangled (width >= 320px) {
		.brand,
		.showcase,
		.entry,
		.ticket {
			--inset: 20px;
		}
	}
	@container tangled (height >= 250px) {
		.showcase :global(article > p) {
			-webkit-line-clamp: 5;
			line-clamp: 5;
			font-size: 1rem;
		}
		.showcase :global(article) {
			gap: 1rem;
		}
	}
	@container tangled (width >= 560px) and (height < 320px) {
		.repos:has(.entry:last-child:nth-child(even)) {
			--pager-cols: 2;
			--pager-rows: 1fr;
		}
		.repos:has(.entry:last-child:nth-child(even)) .entry:nth-child(even) {
			--pager-snap: none;
		}
	}
</style>
