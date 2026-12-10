<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { onMount } from 'svelte';
	import Button from '../../components/Button.svelte';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeHref } from '../../safe.ts';
	import { nodeFor } from '../live.svelte.ts';
	import * as loads from '../loads.ts';

	// `data.loaded`: the replies `load` read, newest first. Read again in the browser on mount,
	// so a new entry shows before the stored page is renewed (as before).
	let { data }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const BlueskyPost = host.post;
	const settings = $derived(data?.settings ?? {});

	type Reply = { $type: string; post: any };

	let isLoaded = $state(false);

	// svelte-ignore state_referenced_locally
	let replies = $state<Reply[]>(((data?.loaded as Reply[] | undefined) ?? []) as Reply[]);

	onMount(async () => {
		const sources = host.liveSources?.();
		if (!settings.uri || !sources) {
			isLoaded = true;
			return;
		}
		try {
			const fresh =
				(await loads.guestbook(nodeFor('guestbook', settings, host.did), sources)) ?? [];
			if (fresh.length > 0) replies = fresh as Reply[];
		} catch (e) {
			console.error('Failed to load guestbook replies', e);
		}
		isLoaded = true;
	});
</script>

<div class="flex h-full flex-col overflow-hidden p-4">
	{#if settings.href}
		<div class="mb-2 flex justify-end">
			<a href={safeHref(settings.href)} target="_blank" rel="noopener noreferrer">
				<Button size="sm">Add a comment on Bluesky</Button>
			</a>
		</div>
	{/if}

	<div class="flex-1 overflow-y-auto">
		{#if replies.length > 0}
			<div class="replies">
				{#each replies as reply (reply.post.uri)}
					<div class="reply">
						<BlueskyPost feedViewPost={reply.post} showAvatar compact showLogo={false} />
					</div>
				{/each}
			</div>
		{:else if isLoaded}
			<div
				class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full items-center justify-center text-center text-sm"
			>
				No comments yet — share your Bluesky post to get started!
			</div>
		{:else}
			<div
				class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full items-center justify-center text-center text-sm"
			>
				Loading comments...
			</div>
		{/if}
	</div>
</div>

<style>
	.reply {
		padding-bottom: 1rem;
		margin-bottom: 1rem;
		border-bottom: 1px solid oklch(0.5 0 0 / 0.1);
	}

	.reply:last-child {
		border-bottom: none;
		margin-bottom: 0;
		padding-bottom: 0;
	}

	.reply :global(img:not([class*='rounded-full'])) {
		max-height: 10rem;
	}

	.reply :global(article) {
		max-height: 10rem;
	}

	@container card (width >= 30rem) {
		.replies {
			columns: 2;
			column-gap: 1.5rem;
			column-rule: 1px solid oklch(0.5 0 0 / 0.15);
		}

		.reply {
			break-inside: avoid;
		}
	}
</style>
