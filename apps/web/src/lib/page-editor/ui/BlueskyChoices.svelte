<script lang="ts" module>
	// The account last chosen in this editor, per page owner, for this tab only. A pasted link or
	// handle always wins over it, and it is never stored. Read once per picker: not reactive state.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const remembered = new Map<string, string>();
</script>

<script lang="ts">
	import { Button, Icon } from '@atmo-dev/kit';
	import { Images, MessageSquare, Pin, Rows3, SquarePlay } from '@sketchyicons/svelte';
	import { untrack } from 'svelte';
	import { safeSrc } from '../../page/safe.ts';
	import { postLink } from '../../page-blocks/media/post-photos.ts';
	import type { FitPost } from '../../page/cards/fit/types.ts';
	import type { Feed } from '../../page/feed.ts';
	import { allowedCard, type IntegrationTarget, type IntegrationChoice } from '../integrations.ts';
	import { bigSocialSettings } from '../social.ts';
	import ActionRow from './ActionRow.svelte';
	import LiveAccount from './LiveAccount.svelte';
	import Skeleton from './Skeleton.svelte';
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
	const memory = untrack(() => owner ?? 'guest');
	let did = $state<string | undefined>(untrack(() => (initial ? '' : remembered.get(memory))));
	let postKey = $state<string>();
	let searching = $state(false);
	const actor = $derived(searching ? undefined : (did ?? owner));
	const own = $derived(!did || did === owner);
	const gallery = $derived(target.kind === 'gallery' || target.kind === 'images');
	const photo = $derived(allowedCard(target, 'image'));
	// The native Now item follows the page owner, never a searched account.
	const latest = $derived(
		!gallery && !target.feeds ? allowedCard(target, 'latestPost') : undefined
	);
	const pinned = $derived(!gallery ? allowedCard(target, 'pinnedPost') : undefined);
	const specific = $derived(!gallery ? allowedCard(target, 'blueskyPost') : undefined);
	const profile = $derived(!gallery ? allowedCard(target, 'bigsocial') : undefined);
	const automatic = $derived(target.kind === 'gallery' || (!gallery && target.feeds));
	// Posts and Photos filter what is listed; nothing is added until a row is chosen.
	const filters = $derived(!gallery && (!!photo || target.feeds) && (!!specific || target.feeds));
	let tab = $state<'posts' | 'photos'>('posts');
	const media = $derived(gallery || tab === 'photos' || (!specific && !target.feeds));
	const listed = $derived(media ? !!photo : !!specific);
	// The native Latest post always follows the page owner: shown whatever account is chosen,
	// and in a place like Now that takes nothing else from Bluesky. Hidden only under Photos.
	const ownLatest = $derived(!!latest && !(media && filters));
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
		if (!account || !listed) return;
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
	function feed(count: number, mediaOnly = false) {
		if (!actor) return;
		const value: Feed = {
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
		};
		onchoose({ kind: 'feed', feed: value });
	}
	const pictures = $derived(
		records?.flatMap(
			(post) =>
				post.embeds?.flatMap((embed) =>
					embed.type === 'images' ? embed.images.map((image) => ({ image, post })) : []
				) ?? []
		) ?? []
	);
	const thumb = (post: FitPost) => {
		for (const embed of post.embeds ?? []) {
			if (embed.type === 'images' && embed.images[0])
				return { src: embed.images[0].src, alt: embed.images[0].alt, video: false };
			if (embed.type === 'video' && embed.poster)
				return { src: embed.poster, alt: embed.alt ?? '', video: true };
			if (embed.type === 'external' && embed.image)
				return { src: embed.image, alt: '', video: false };
		}
	};
	// "2h ago", "Yesterday": read in the browser only, where the picker runs.
	const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
	function when(value?: string) {
		const time = Date.parse(value ?? '');
		if (Number.isNaN(time)) return '';
		const minutes = Math.round((time - Date.now()) / 60_000);
		if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute');
		const hours = Math.round(minutes / 60);
		if (Math.abs(hours) < 24) return relative.format(hours, 'hour');
		const days = Math.round(hours / 24);
		if (Math.abs(days) < 7) return relative.format(days, 'day');
		return new Date(time).toLocaleDateString(undefined, {
			month: 'short',
			day: 'numeric',
			...(Math.abs(days) > 300 ? { year: 'numeric' } : {})
		});
	}
</script>

{#snippet mark(img: typeof Pin)}<span
		aria-hidden="true"
		class="bg-base-100 dark:bg-base-800 grid size-9 shrink-0 place-content-center rounded-lg"
	>
		<Icon {img} size={18} />
	</span>{/snippet}

{#if target.feeds || gallery || specific || photo || profile || pinned}
	<LiveAccount
		{did}
		owner={owner ? 'My account' : undefined}
		ownerDid={owner}
		profile={initial}
		onchoose={(id) => {
			did = id;
			tab = 'posts';
			if (id) remembered.set(memory, id);
			else remembered.delete(memory);
		}}
		onsearch={(value) => (searching = value)}
		onpost={(key) => (postKey = key)}
	/>
{/if}
{#if filters && actor}
	<div
		role="group"
		aria-label="Show"
		class="bg-base-100 dark:bg-base-900 grid grid-cols-2 gap-1 rounded-xl p-1"
	>
		{#each [['posts', 'Posts'], ['photos', 'Photos']] as const as [value, label] (value)}
			<button
				type="button"
				aria-pressed={tab === value}
				class={[
					'focus-visible:ring-accent-500 min-h-9 cursor-pointer rounded-lg text-sm font-medium outline-none focus-visible:ring-2',
					tab === value
						? 'bg-base-50 dark:bg-base-800 text-base-950 dark:text-base-50 shadow-sm'
						: 'text-base-600 dark:text-base-400 hover:text-base-950 dark:hover:text-base-50'
				]}
				onclick={() => (tab = value)}
			>
				{label}
			</button>
		{/each}
	</div>
{/if}
{#if ownLatest || (actor && automatic) || (!media && pinned)}
	{@const rows = ownLatest || (!media && !!pinned && (!!actor || !owner)) || (!!actor && automatic)}
	{#if rows}
		<div class="grid gap-0.5" data-automatic>
			<p class="text-base-500 px-2 text-xs">Updates automatically</p>
			{#if ownLatest}<ActionRow
					label="Latest post"
					hint={owner ? 'Always shows your newest post' : 'Shows your newest post after sign-in'}
					onclick={() => latest && onchoose({ kind: 'card', element: latest, settings: {} })}
				>
					{#snippet leading()}{@render mark(MessageSquare)}{/snippet}
				</ActionRow>{/if}
			{#if !media}
				{#if !latest && actor && automatic}<ActionRow
						label="Latest post"
						hint="Always shows the newest post"
						onclick={() => feed(1)}
					>
						{#snippet leading()}{@render mark(MessageSquare)}{/snippet}
					</ActionRow>{/if}
				{#if pinned && (actor || !owner)}<ActionRow
						label={own ? 'My pinned post' : 'Pinned post'}
						hint={!owner && own
							? 'Shows your pinned post after sign-in'
							: own
								? 'Follows the post you pin on Bluesky'
								: 'Follows this account’s pinned post'}
						onclick={() =>
							pinned && onchoose({ kind: 'card', element: pinned, settings: own ? {} : { did } })}
					>
						{#snippet leading()}{@render mark(Pin)}{/snippet}
					</ActionRow>{/if}
				{#if actor && automatic}<ActionRow
						label="Recent posts"
						hint="Shows the last 5 posts"
						onclick={() => feed(5)}
					>
						{#snippet leading()}{@render mark(Rows3)}{/snippet}
					</ActionRow>{/if}
			{:else if actor && automatic}<ActionRow
					label="Recent photos"
					hint="New photos appear by themselves"
					onclick={() => feed(6, true)}
				>
					{#snippet leading()}{@render mark(Images)}{/snippet}
				</ActionRow>{/if}
		</div>
	{/if}
{/if}
{#if actor && listed}
	<div class="grid min-w-0 gap-1">
		<div class="flex min-h-8 items-center justify-between gap-1 px-2">
			<p class="text-base-500 text-xs">{media ? 'Copy a photo' : 'Choose a post'}</p>
			{#if postKey}<Button size="sm" variant="ghost" onclick={() => (postKey = undefined)}>
					Show all
				</Button>{/if}
		</div>
		{#if failed}<p role="alert" class="px-2 text-sm">
				Couldn’t load posts. <Button variant="ghost" size="sm" onclick={() => retry++}>
					Retry
				</Button>
			</p>
		{:else if !records}<Skeleton rows={media ? 6 : 3} grid={media} label="Loading posts" />
		{:else if media}
			{#if pictures.length}<div class="grid grid-cols-3 gap-1.5" data-photos>
					{#each pictures as { image, post }, i (i)}
						<button
							type="button"
							class="bg-base-100 dark:bg-base-800 focus-visible:ring-accent-500 aspect-square cursor-pointer overflow-hidden rounded-lg outline-none hover:opacity-85 focus-visible:ring-2"
							aria-label={`Copy photo ${i + 1}: ${image.alt || post.text || 'No description'}`}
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
							<img
								src={safeSrc(image.src)}
								alt={image.alt}
								loading="lazy"
								class="size-full object-cover"
							/>
						</button>
					{/each}
				</div>
			{:else}<p role="status" class="px-2 text-sm">No photos in these posts.</p>{/if}
		{:else}
			<div class="grid min-w-0 gap-0.5">
				{#each records as post (post.uri)}
					{@const picture = thumb(post)}
					<button
						type="button"
						data-post
						class="hover:bg-base-100 dark:hover:bg-base-800 focus-visible:ring-accent-500 flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left outline-none focus-visible:ring-2"
						onclick={() => {
							if (specific)
								onchoose({
									kind: 'card',
									element: specific,
									settings: { uri: post.uri, href: postLink(post) }
								});
						}}
					>
						<span class="grid min-w-0 flex-1 gap-0.5">
							<span class="line-clamp-2 text-sm wrap-anywhere">
								{post.text || picture?.alt || (picture?.video ? 'Video' : 'Post')}
							</span>
							{#if post.createdAt}<span class="text-base-500 text-xs">
									{when(post.createdAt)}
								</span>{/if}
						</span>
						{#if picture?.src}<span
								class="bg-base-100 dark:bg-base-800 relative size-12 shrink-0 overflow-hidden rounded-lg"
							>
								<img
									class="size-full object-cover"
									src={safeSrc(picture.src)}
									alt={picture.alt}
									loading="lazy"
								/>
								{#if picture.video}<span
										class="absolute inset-0 grid place-content-center bg-black/25 text-white"
									>
										<Icon img={SquarePlay} size={18} />
									</span>{/if}
							</span>{/if}
					</button>
				{:else}<p role="status" class="px-2 text-sm">
						{postKey ? 'Post unavailable.' : 'No recent posts.'}
					</p>{/each}
			</div>
		{/if}
	</div>
{/if}
{#if actor && profile}<Button
		size="sm"
		variant="ghost"
		class="text-base-500 justify-self-start"
		onclick={() => {
			const settings = bigSocialSettings(`https://bsky.app/profile/${actor}`);
			if (settings && profile) onchoose({ kind: 'card', element: profile, settings });
		}}
	>
		Add profile link
	</Button>{/if}
