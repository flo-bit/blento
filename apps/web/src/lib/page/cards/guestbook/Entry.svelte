<script lang="ts">
	import RelativeTime from '../../components/RelativeTime.svelte';
	import { safeSrc } from '../../safe.ts';
	import { postTime } from '../fit/adapt.ts';
	import type { FitPost, ReadPost } from '../fit/types.ts';

	// One reply, as a line in the book: who, when and what they wrote. It fills the row it is
	// given and never scrolls. The message ends at a whole line; the reader has the rest, the
	// links and the media.
	let { post, read }: { post: FitPost; read: ReadPost } = $props();

	let down: { x: number; y: number } | undefined;
	const text = $derived(post.text.trim());
	const when = $derived(postTime(post));
	const attachment = $derived.by(() => {
		if (post.sensitive) return { title: 'Media is on Bluesky' };
		for (const embed of post.embeds ?? []) {
			if (embed.type === 'images' && embed.images.length) {
				const count = embed.images.length;
				return {
					title: count > 1 ? `${count} photos` : embed.images[0].alt || 'Photo',
					thumb: embed.images[0].src
				};
			}
			if (embed.type === 'video') {
				return { title: embed.alt || 'Video', thumb: embed.poster, video: true };
			}
			if (embed.type === 'external') {
				return {
					title: embed.title || URL.parse(embed.uri)?.hostname || 'Link',
					thumb: embed.image
				};
			}
			if (embed.type === 'quote' && embed.post) {
				return {
					title: `${embed.post.author.name}: ${embed.post.text}`,
					thumb: embed.post.author.avatar
				};
			}
			if (embed.type === 'record') return { title: embed.title, thumb: embed.image };
		}
	});
	const preview = $derived(text.length > 100 ? `${text.slice(0, 100)}…` : text);
	const muted = 'text-base-500 dark:text-base-400 accent:text-accent-950/70';
</script>

<button
	type="button"
	class="entry focus-visible:outline-accent-500 accent:focus-visible:outline-accent-950 cursor-pointer text-left focus-visible:outline-2 focus-visible:-outline-offset-3"
	aria-haspopup="dialog"
	aria-label={`Read ${post.author.name}’s reply: ${preview || attachment?.title || 'Reply'}`}
	onpointerdown={(event) => (down = { x: event.clientX, y: event.clientY })}
	onpointercancel={() => (down = undefined)}
	onclick={(event) => {
		// A native swipe cancels the pointer. Ignore mouse drags as well, but keep keyboard clicks.
		if (event.detail && (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8))
			return;
		read(post, event.currentTarget);
	}}
>
	<span class="frame">
		{#if post.author.avatar}
			<img
				class="avatar"
				src={safeSrc(post.author.avatar)}
				alt=""
				loading="lazy"
				draggable="false"
			/>
		{:else}
			<span class="avatar initial bg-base-300/70 dark:bg-base-700/70 accent:bg-accent-950/15">
				{[...post.author.name.trim()][0]?.toUpperCase() ?? ''}
			</span>
		{/if}
		<span class="body">
			<span class="head">
				<span class="name">{post.author.name}</span>
				{#if when}
					<span class={['when', muted]}><RelativeTime date={when} locale="en-US" /></span>
				{/if}
			</span>
			{#if text}
				<span class="fit"><span class="text">{text}</span></span>
			{/if}
			{#if attachment}
				<span class="attachment">
					{#if attachment.thumb}
						<span class="thumb">
							<img src={safeSrc(attachment.thumb)} alt="" loading="lazy" draggable="false" />
							{#if attachment.video}
								<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
									<path d="M8 5.5v13l11-6.5z" />
								</svg>
							{/if}
						</span>
					{/if}
					<span class="title">{attachment.title}</span>
				</span>
			{/if}
		</span>
	</span>
</button>

<style>
	.entry {
		container: entry / size;
		display: block;
		width: 100%;
		height: 100%;
		border-radius: var(--guestbook-radius, 0);
		background: var(--guestbook-paper, transparent);
		box-shadow: var(--guestbook-shadow, none);
		color: inherit;
	}
	@media (hover: hover) {
		.entry:hover {
			background: var(
				--guestbook-paper-hover,
				color-mix(in srgb, currentColor 5%, var(--guestbook-paper, transparent))
			);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.entry {
			transition: background-color 0.15s;
		}
	}
	.frame {
		display: flex;
		gap: 0.625rem;
		width: 100%;
		height: 100%;
		padding: var(--guestbook-pad, 0.625rem 1rem);
	}
	.avatar {
		flex: none;
		width: 2rem;
		height: 2rem;
		margin-top: 0.125rem;
		border-radius: 999px;
		object-fit: cover;
	}
	.initial {
		display: grid;
		place-items: center;
		font-size: 0.8125rem;
		font-weight: 600;
	}
	.body {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
	}
	.head {
		display: flex;
		flex: none;
		align-items: baseline;
		gap: 0.375rem;
		min-width: 0;
		padding-inline-end: var(--guestbook-head-inset, 0);
		line-height: 1.25rem;
	}
	.name {
		overflow: hidden;
		font-size: 0.875rem;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.when {
		flex: none;
		font-size: 0.75rem;
	}

	/* The message takes the room the row has left and ends at a whole line. */
	.fit {
		container-type: size;
		display: block;
		flex: 1;
		min-height: 1.25rem;
	}
	.text {
		display: block;
		overflow: hidden;
		white-space: pre-line;
		overflow-wrap: anywhere;
		font-size: 0.875rem;
		line-height: 1.25rem;
		max-height: 100cqh;
		max-height: round(down, 100cqh, 1.25rem);
	}
	@supports (height: calc(1px * tan(atan2(1px, 1px)))) and (height: round(down, 1lh, 1px)) {
		.text {
			--lines: max(1, round(down, tan(atan2(100cqh, 1.25rem)) + 0.02, 1));
			display: -webkit-box;
			max-height: calc(var(--lines) * 1.25rem);
			-webkit-box-orient: vertical;
			-webkit-line-clamp: var(--lines);
			line-clamp: var(--lines);
		}
	}

	/* A photo, video, link or quote: a thumbnail and a line. The reader shows it whole. */
	.attachment {
		display: flex;
		flex: none;
		align-items: center;
		align-self: flex-start;
		gap: 0.375rem;
		min-width: 0;
		max-width: 100%;
		margin-top: 0.375rem;
		padding: 0.125rem;
		border-radius: 0.5rem;
		background: color-mix(in srgb, currentColor 7%, transparent);
	}
	.thumb {
		position: relative;
		display: grid;
		flex: none;
		place-items: center;
		width: 1.25rem;
		height: 1.25rem;
		overflow: hidden;
		border-radius: 0.375rem;
	}
	.thumb img {
		grid-area: 1 / 1;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.thumb svg {
		grid-area: 1 / 1;
		z-index: 1;
		width: 70%;
		height: 70%;
		color: white;
		filter: drop-shadow(0 0 2px rgb(0 0 0 / 0.6));
	}
	.title {
		overflow: hidden;
		padding-inline: 0.125rem 0.375rem;
		font-size: 0.75rem;
		line-height: 1.25rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.thumb + .title {
		padding-left: 0;
	}

	/* A photo with room: the picture itself, beside the words. */
	@container entry (height >= 8rem) and (width >= 18rem) {
		.attachment:has(.thumb) .thumb {
			width: 2.5rem;
			height: 2.5rem;
		}
		.attachment:has(.thumb) {
			padding: 0.1875rem;
			border-radius: 0.625rem;
		}
	}

	/* Tiny cards: tighter, and the avatar gives the name its room. */
	@container entry (width < 12rem) {
		.frame {
			gap: 0.5rem;
			padding: var(--guestbook-pad, 0.5rem 0.75rem);
		}
		.avatar {
			width: 1.25rem;
			height: 1.25rem;
			margin-top: 0;
		}
		.initial {
			font-size: 0.625rem;
		}
	}
	/* The smallest cards: the avatar beside the name, the words under both. */
	@container entry (width < 9rem) {
		.frame {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr);
			grid-template-rows: auto minmax(0, 1fr);
			gap: 0.125rem 0.375rem;
			padding: var(--guestbook-pad, 0.375rem 0.5rem);
		}
		.body {
			display: contents;
		}
		.when {
			display: none;
		}
		.fit,
		.attachment {
			grid-column: 1 / -1;
		}
		.text {
			font-size: 0.8125rem;
			line-height: 1.125rem;
			max-height: round(down, 100cqh, 1.125rem);
		}
	}
	@supports (height: calc(1px * tan(atan2(1px, 1px)))) and (height: round(down, 1lh, 1px)) {
		@container entry (width < 9rem) {
			.text {
				--lines: max(1, round(down, tan(atan2(100cqh, 1.125rem)) + 0.02, 1));
				max-height: calc(var(--lines) * 1.125rem);
			}
		}
	}
	/* A short row: the words, or the attachment when there are none. */
	@container entry (height < 5.25rem) {
		.frame {
			padding-block: 0.25rem;
		}
		.fit + .attachment {
			display: none;
		}
	}
</style>
