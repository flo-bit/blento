<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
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

	const live = useLive(
		host,
		(sources) =>
			loads.githubContributors(nodeFor('githubContributors', settings, host.did), sources),
		() => !!(data?.loaded as unknown[] | undefined)?.length || !owner || !repo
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

{#if !owner || !repo}
	{#if canEdit()}
		<div class="flex h-full w-full items-center justify-center">
			<span class="text-base-400 dark:text-base-500 accent:text-accent-300 text-sm">
				Enter a repository
			</span>
		</div>
	{/if}
{:else}
	<ImageGrid items={gridItems} {layout} {shape} tooltip />
{/if}
