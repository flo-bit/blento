<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { siGithub } from 'simple-icons';
	import Button from '../../components/Button.svelte';
	import { getPageHost, noAction, type CardData } from '../../context.ts';
	import { platformSvg } from '../../platforms.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import { safeHref } from '../../safe.ts';
	import GithubContributionsGraph from './GithubContributionsGraph.svelte';
	import type { GitHubContributionsData } from './types.ts';

	// `data.loaded`: the profile `load` read; `live` in the browser when the render had none. The
	// graph is drawn in the browser only, as before.
	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const qrOverlay = host.qr ?? noAction;
	const settings = $derived(data?.settings ?? {});
	const browser = typeof document !== 'undefined';

	const githubUrl = $derived(`https://github.com/${settings.user}`);
	const live = useLive(
		host,
		(sources) => loads.githubProfile(nodeFor('githubProfile', settings, host.did), sources),
		() => !!data?.loaded || !settings.user
	);
	const contributionsData = $derived(
		(data?.loaded ?? live.value) as GitHubContributionsData | undefined
	);
</script>

<div class="github-profile-card h-full overflow-hidden p-4">
	<div class="flex h-full flex-col justify-between">
		<!-- Header -->
		<div class="flex justify-between">
			<div class="flex items-center gap-3">
				<div class="fill-base-950 size-6 shrink-0 dark:fill-white [&_svg]:size-full">
					{@html platformSvg('github')}
				</div>
				<a
					href={safeHref(githubUrl)}
					target="_blank"
					rel="noopener noreferrer"
					class=" flex truncate text-2xl font-bold transition-colors"
				>
					{settings.user}
				</a>
			</div>

			<div class="github-follow z-50">
				<Button href={safeHref(githubUrl)} target="_blank" rel="noopener noreferrer">Follow</Button>
			</div>
		</div>

		{#if contributionsData && browser}
			<div class="flex opacity-100 transition-opacity duration-300 starting:opacity-0">
				<div class="github-graph github-graph-compact">
					<GithubContributionsGraph data={contributionsData} isBig={false} />
				</div>
				<div class="github-graph github-graph-expanded">
					<GithubContributionsGraph data={contributionsData} isBig={true} />
				</div>
			</div>
		{/if}
	</div>
</div>

{#if (settings.href || settings.user) && !isEditing}
	<a
		href={safeHref(settings.href || githubUrl)}
		class="absolute inset-0 h-full w-full"
		target="_blank"
		rel="noopener noreferrer"
		use:qrOverlay={{
			context: {
				title: settings.user,
				icon: siGithub.svg,
				iconColor: siGithub.hex
			}
		}}
	>
		<span class="sr-only">Show on github</span>
	</a>
{/if}

<style>
	.github-follow,
	.github-graph-expanded {
		display: none;
	}

	.github-graph-compact {
		display: flex;
		width: 100%;
	}

	@container card (width >= 18rem) {
		.github-follow {
			display: inline-flex;
		}
	}

	@container card (height >= 12rem) {
		.github-graph-compact {
			display: none;
		}

		.github-graph-expanded {
			display: flex;
			width: 100%;
		}
	}
</style>
