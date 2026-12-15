<script lang="ts">
	import { Avatar, Icon, Modal, PostContent, type Photo } from '@atmo-dev/kit';
	import { ArrowUpRight, Heart, MessageCircle, Repeat2 } from '@sketchyicons/svelte';
	import { siBluesky } from 'simple-icons';
	import RelativeTime from '../../components/RelativeTime.svelte';
	import { safeHref, safeSrc } from '../../safe.ts';
	import { postTime } from './adapt.ts';
	import PhotoStrip from './PhotoStrip.svelte';
	import type { FitPost } from './types.ts';

	// A post, read in place: Kit's post body in a themed dialog. A true gallery becomes one
	// sideways strip of every photo; classic image posts keep Kit's mosaic. The dialog fits the
	// visible viewport: the strip gives up height first, and only an unusually long post makes
	// the body scroll.
	let { post, trigger, close }: { post: FitPost; trigger: HTMLElement; close: () => void } =
		$props();
	const gallery = $derived(
		post.imageKind === 'gallery' ? post.embeds?.find((embed) => embed.type === 'images') : undefined
	);
	const photos = $derived<Photo[]>(
		(gallery?.images ?? []).map((image) => ({
			src: image.fullsize || image.src,
			thumbnail: image.src,
			alt: image.alt,
			width: image.width,
			height: image.height
		}))
	);
	const body = $derived(
		gallery ? { ...post, embeds: post.embeds?.filter((embed) => embed !== gallery) } : post
	);
	const when = $derived(postTime(post));
	let open = $state(true);
	const muted = 'text-base-600 dark:text-base-400';
	// Only what the AppView counted. An absent count is unknown, not zero.
	const counts = $derived(
		[
			{ icon: MessageCircle, value: post.replyCount, one: 'reply', many: 'replies' },
			{ icon: Repeat2, value: post.repostCount, one: 'repost', many: 'reposts' },
			{ icon: Heart, value: post.likeCount, one: 'like', many: 'likes' }
		].filter((count) => Number.isInteger(count.value))
	);
	const number = new Intl.NumberFormat('en-US', { notation: 'compact' });
</script>

<Modal
	bind:open
	title={`Post by ${post.author.name}`}
	aria-describedby={undefined}
	class="flex max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-[35rem] flex-col overflow-hidden p-0 sm:p-0 [&>header]:absolute [&>header]:top-4 [&>header]:right-5 [&>header]:z-10 [&>header]:mb-0 [&>header>div]:sr-only"
	onCloseAutoFocus={(event) => {
		event.preventDefault();
		trigger.focus({ preventScroll: true });
		close();
	}}
>
	<div class="reader flex min-h-0 flex-1 flex-col">
		<div class="flex flex-none items-center gap-3 px-5 pt-4 pr-16 pb-3">
			<Avatar name={post.author.name} src={safeSrc(post.author.avatar)} size={40} />
			<div class="min-w-0">
				<p class="truncate font-semibold">{post.author.name}</p>
				<p class={['truncate text-sm', muted]}>
					@{post.author.handle}{#if when}&nbsp;· <time datetime={when.toISOString()}>
							<RelativeTime date={when} locale="en-US" />
						</time>{/if}
				</p>
			</div>
		</div>
		<div class="content flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain pb-5">
			{#if body.text || body.embeds?.length}
				<div
					class="flex-none px-5 pt-1 [&>p]:text-base [&>p]:leading-6 sm:[&>p]:text-[1.0625rem] sm:[&>p]:leading-relaxed"
				>
					<PostContent post={body} embedProviders={[]} />
				</div>
			{/if}
			{#if post.sensitive}
				<p class={['flex-none px-5 text-sm', muted]}>
					This post has media behind a content label. It opens on Bluesky.
				</p>
			{/if}
			{#if photos.length}
				<div class="gallery"><PhotoStrip {photos} /></div>
			{/if}
			{#if counts.length}
				<ul class={['flex flex-none gap-6 px-5 text-sm tabular-nums', muted]}>
					{#each counts as count (count.many)}
						<li class="flex items-center gap-1.5">
							<Icon img={count.icon} size={17} />
							<span>
								{number.format(count.value ?? 0)}<span class="sr-only">
									{count.value === 1 ? count.one : count.many}
								</span>
							</span>
						</li>
					{/each}
				</ul>
			{/if}
			<div class="border-base-200 dark:border-base-800 mx-5 flex-none border-t pt-4">
				<a
					class="text-accent-700 dark:text-accent-300 inline-flex min-h-6 items-center gap-2 text-sm font-semibold"
					href={safeHref(post.href)}
					target="_blank"
					rel="noopener noreferrer"
				>
					<svg viewBox="0 0 24 24" class="size-4" fill="currentColor" aria-hidden="true">
						<path d={siBluesky.path} />
					</svg>
					Open on Bluesky <Icon img={ArrowUpRight} size={16} />
				</a>
			</div>
		</div>
	</div>
</Modal>

<style>
	.reader :global(a) {
		text-decoration: none;
	}
	.reader :global(a:hover) {
		text-decoration: none;
	}
	.reader :global(a:focus-visible) {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
	/* The strip takes what is left after the words, counts and footer: up to 300px, never a
	   sliver. Below its floor the body scrolls instead (very short viewports, large text). */
	@media (max-height: 430px) {
		.reader .content {
			gap: 0.5rem;
			padding-bottom: 0.625rem;
		}
		.reader .content > div:last-child {
			padding-top: 0.5rem;
		}
	}
	.gallery {
		flex: 1 1 18.75rem;
		min-height: clamp(7rem, 30dvh, 9.5rem);
		max-height: 18.75rem;
	}
</style>
