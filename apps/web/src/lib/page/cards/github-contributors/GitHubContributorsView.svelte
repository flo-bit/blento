<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { safeSrc, safeHref } from '../../safe.ts';
	import AppExample from '../apps/AppExample.svelte';
	import Pager from '../fit/Pager.svelte';
	import LiveStatus from '../LiveStatus.svelte';
	import ImageGrid from '../../components/ImageGrid.svelte';
	import { getPageHost, type CardData } from '../../context.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';

	type GitHubContributor = {
		username: string;
		avatarUrl: string | null;
		contributions: number;
		anonymous: boolean;
	};

	// `data.loaded`: the contributors `load` read; in the browser only when the render had none.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const canEdit = () => editing || !!host.canEdit?.();

	let owner: string = $derived(settings.owner ?? '');
	let repo: string = $derived(settings.repo ?? '');
	let layout: 'grid' | 'cinema' = $derived(settings.layout ?? 'grid');
	let shape: 'square' | 'circle' = $derived(settings.shape ?? 'square');

	const repository = useLive(
		host,
		(sources) => loads.repository(owner, repo, sources),
		() => !owner || !repo || settings.look !== 'repository' || !!data?.loaded
	);
	const details = $derived(
		(data?.loaded as { repository?: typeof repository.value } | undefined)?.repository ??
			repository.value
	);
	const live = useLive(
		host,
		(sources) =>
			loads.githubContributors(nodeFor('githubContributors', settings, host.did), sources),
		() => settings.look === 'repository' || Array.isArray(data?.loaded) || !owner || !repo
	);
	let allContributors: GitHubContributor[] = $derived(
		((data?.loaded as GitHubContributor[] | undefined)?.length
			? data?.loaded
			: (live.value ?? [])) as GitHubContributor[]
	);

	let namedContributors: GitHubContributor[] = $derived(
		allContributors.filter((c) => !c.anonymous)
	);

	let gridItems = $derived(
		namedContributors.map((c) => ({
			imageUrl: c.avatarUrl,
			link: `https://github.com/${c.username}`,
			label: c.username
		}))
	);
</script>

{#if editing && (!owner || !repo)}
	<AppExample hint="Enter a GitHub repository">
		<div class="absolute inset-0 flex flex-col items-center justify-center gap-2">
			{#if settings.look !== 'repository'}
				{@const avatar = [
					'aspect-square max-h-full w-1/4 object-cover',
					shape === 'circle' || settings.look === 'people' ? 'rounded-full' : 'rounded-md'
				]}
				<div class="flex min-h-0 items-center justify-center gap-1">
					<img alt="" class={avatar} src="/home/leo.webp" />
					<img alt="" class={avatar} src="/home/corgi.webp" />
					<img alt="" class={avatar} src="/home/lisbon.webp" />
				</div>
			{/if}
			<strong class="text-sm">sveltejs/svelte</strong>
		</div>
	</AppExample>
{:else if !owner || !repo}
	<div class="grid h-full place-items-center p-3 text-center text-sm">
		{canEdit() ? 'Enter a repository' : 'Repository unavailable'}
	</div>
{:else if settings.look === 'repository'}
	<a
		class="repo flex h-full flex-col justify-center gap-1 overflow-hidden p-3 hover:bg-current/5 focus-visible:-outline-offset-2"
		target="_blank"
		rel="noopener noreferrer"
		href={safeHref(`https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`)}
	>
		<span class="truncate text-xs opacity-70">GitHub · {owner}</span>
		<strong class="truncate text-xl">{repo}</strong>
		{#if details?.description}<span class="description line-clamp-3 text-sm wrap-anywhere">
				{details.description}
			</span>{/if}
		{#if details}<div class="flex flex-wrap gap-2 text-xs opacity-80">
				{details.language ?? ''}
				{#if details.stars != null}<span>
						{details.stars} stars
					</span>{/if}{#if details.forks != null}<span>{details.forks} forks</span>{/if}
			</div>{/if}
	</a>
{:else if !namedContributors.length}
	<div class="flex h-full flex-col items-center justify-center gap-1 p-3 text-center">
		<strong class="max-w-full truncate">{owner}/{repo}</strong>
		<div class="text-sm">
			<LiveStatus
				pending={!Array.isArray(data?.loaded) && live.pending}
				loading="Loading contributors…"
				unavailable={live.value || Array.isArray(data?.loaded)
					? 'No public contributors'
					: 'Contributors unavailable'}
			/>
		</div>
	</div>
{:else if settings.look === 'people'}
	<Pager label="Contributors">
		{#each namedContributors as person (person.username)}<div role="listitem">
				<a
					class="flex h-full items-center gap-2 px-3 hover:bg-current/5 focus-visible:-outline-offset-2"
					href={safeHref(`https://github.com/${encodeURIComponent(person.username)}`)}
					target="_blank"
					rel="noopener noreferrer"
				>
					{#if person.avatarUrl}<img
							class="size-8 rounded-full"
							src={safeSrc(person.avatarUrl)}
							alt=""
							loading="lazy"
						/>{/if}<span class="truncate">{person.username}</span><span
						class="ml-auto text-sm opacity-70"
					>
						{person.contributions}<span class="sr-only"> contributions</span>
					</span>
				</a>
			</div>{/each}
	</Pager>
{:else}
	<ImageGrid items={gridItems} {layout} {shape} tooltip />
{/if}

<style>
	.repo {
		container: repository / size;
	}
	@container repository (height < 9rem) {
		.description {
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
	}
	@container repository (height < 6.5rem) {
		.description,
		.repo div {
			display: none;
		}
	}
</style>
