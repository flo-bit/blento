<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import { untrack } from 'svelte';
	import { safeSrc } from '../../page/safe.ts';
	import { postLink } from '../../page-blocks/media/post-photos.ts';
	import type { FitPost } from '../../page/cards/fit/types.ts';
	import { allowedCard, type IntegrationTarget, type IntegrationChoice } from '../integrations.ts';
	import { bigSocialSettings } from '../social.ts';
	import LiveAccount from './LiveAccount.svelte';
	let {
		owner,
		target,
		initial,
		onchoose
	}: {
		owner?: string;
		target: IntegrationTarget;
		initial: string;
		onchoose: (choice: IntegrationChoice) => void;
	} = $props();
	let did = $state<string | undefined>(untrack(() => (initial ? '' : undefined)));
	let postKey = $state<string>();
	let searching = $state(false);
	const actor = $derived(searching ? undefined : (did ?? owner));
	const gallery = $derived(target.kind === 'gallery' || target.kind === 'images');
	const photo = $derived(allowedCard(target, 'image'));
	// The native Now item follows the page owner, never a searched account.
	const latest = $derived(
		!gallery && !target.feeds ? allowedCard(target, 'latestPost') : undefined
	);
	const specific = $derived(!gallery ? allowedCard(target, 'blueskyPost') : undefined);
	const profile = $derived(!gallery ? allowedCard(target, 'bigsocial') : undefined);
	let photos = $state(false);
	const media = $derived(gallery || photos || (!specific && !target.feeds));
	let records = $state.raw<FitPost[]>();
	let failed = $state(false);
	let retry = $state(0);
	$effect(() => {
		const account = actor,
			images = media,
			key = postKey;
		void retry;
		records = undefined;
		failed = false;
		if (!account || (!specific && !photo)) return;
		const controller = new AbortController();
		void import('../live.ts')
			.then((live) => live.posts(account, images, key, controller.signal))
			.then((result) => {
				if (!controller.signal.aborted) records = result;
			})
			.catch(() => {
				if (!controller.signal.aborted) failed = true;
			});
		return () => controller.abort();
	});
	function automatic(count: number, mediaOnly = false) {
		if (!actor) return;
		onchoose({
			kind: 'feed',
			feed: {
				sources: [
					{
						kind: 'posts',
						count,
						...(did ? { authorDid: did } : {}),
						...(mediaOnly ? { mediaOnly: true } : {})
					}
				],
				count,
				...(mediaOnly ? { presentation: target.kind === 'tile' ? 'carousel' : 'gallery' } : {})
			}
		});
	}
	const pictures = $derived(
		records?.flatMap(
			(post) =>
				post.embeds?.flatMap((embed) =>
					embed.type === 'images' ? embed.images.map((image) => ({ image, post })) : []
				) ?? []
		) ?? []
	);
</script>

{#if latest}
	<Button
		size="sm"
		variant="secondary"
		onclick={() => latest && onchoose({ kind: 'card', element: latest, settings: {} })}
	>
		Latest post
	</Button>
	<p class="text-base-500 text-xs">
		{owner ? 'Updates automatically from your account.' : 'Shows your latest post after sign-in.'}
	</p>
{/if}
{#if target.feeds || gallery || specific || photo || profile}
	<LiveAccount
		{did}
		owner={owner ? 'My account' : undefined}
		profile={initial}
		onchoose={(id) => {
			did = id;
			photos = false;
		}}
		onsearch={(value) => (searching = value)}
		onpost={(key) => (postKey = key)}
	/>
{/if}
{#if actor}
	{#if target.kind === 'gallery' || (!gallery && target.feeds)}
		<div class="grid gap-1.5">
			<p class="text-base-500 text-xs">Updates automatically</p>
			<div class="flex flex-wrap gap-1.5">
				{#if !gallery}<Button size="sm" variant="secondary" onclick={() => automatic(1)}>
						Latest post
					</Button><Button size="sm" variant="secondary" onclick={() => automatic(5)}>
						Recent posts
					</Button>{/if}
				<Button size="sm" variant="secondary" onclick={() => automatic(6, true)}>Media</Button>
			</div>
		</div>
	{/if}
	{#if profile}<Button
			size="sm"
			variant="ghost"
			class="justify-start"
			onclick={() => {
				const settings = bigSocialSettings(`https://bsky.app/profile/${actor}`);
				if (settings && profile) onchoose({ kind: 'card', element: profile, settings });
			}}
		>
			Add profile link
		</Button>{/if}
	{#if specific || photo}
		<div class="flex flex-wrap items-center justify-between gap-1">
			<h4 class="text-sm font-medium">{media ? 'Copy a photo' : 'Choose a post'}</h4>
			{#if postKey}<Button size="sm" variant="ghost" onclick={() => (postKey = undefined)}>
					Show all
				</Button>
			{:else if photo && specific}<Button
					size="sm"
					variant="ghost"
					onclick={() => (photos = !photos)}
				>
					{photos ? 'Posts' : 'Photos'}
				</Button>{/if}
		</div>
		{#if failed}<p role="alert" class="text-sm">
				Couldn’t load posts. <Button variant="ghost" size="sm" onclick={() => retry++}>
					Retry
				</Button>
			</p>
		{:else if !records}<p role="status" class="text-sm">Loading posts…</p>
		{:else if media && photo}
			{#if pictures.length}<div class="grid grid-cols-3 gap-1.5">
					{#each pictures as { image, post }, i (i)}
						<button
							type="button"
							class="aspect-square cursor-pointer overflow-hidden rounded-lg"
							aria-label={`Copy photo ${i + 1}: ${image.alt || post.text}`}
							onclick={() => {
								if (photo)
									onchoose({
										kind: 'card',
										element: photo,
										settings: {
											image: image.fullsize || image.src,
											alt: image.alt,
											href: postLink(post)
										}
									});
							}}
						>
							<img src={safeSrc(image.src)} alt={image.alt} class="size-full object-cover" />
						</button>
					{/each}
				</div>
			{:else}<p role="status" class="text-sm">No photos in these posts.</p>{/if}
		{:else if specific}
			<div class="grid min-w-0 gap-1">
				{#each records as post (post.uri)}
					{@const image = post.embeds?.find((e) => e.type === 'images')?.images[0]}
					<button
						type="button"
						data-post
						class="hover:bg-base-100 dark:hover:bg-base-800 flex min-w-0 cursor-pointer items-center gap-3 rounded-lg p-2 text-left"
						onclick={() => {
							if (specific)
								onchoose({
									kind: 'card',
									element: specific,
									settings: { uri: post.uri, href: postLink(post) }
								});
						}}
					>
						{#if image}<img
								class="size-14 shrink-0 rounded-lg object-cover"
								src={safeSrc(image.src)}
								alt={image.alt}
							/>{/if}
						<span class="min-w-0 text-sm">
							<span class="line-clamp-3 wrap-anywhere">
								{post.text || image?.alt || 'View post'}
							</span><span class="text-base-500 text-xs">
								{post.author.name} · {post.createdAt?.slice(0, 10)}
							</span>
						</span>
					</button>
				{:else}<p role="status" class="text-sm">
						{postKey ? 'Post unavailable.' : 'No recent posts.'}
					</p>{/each}
			</div>
		{/if}
	{/if}
{/if}
