<script lang="ts">
	import { siBluesky } from 'simple-icons';
	import RelativeTime from '../../components/RelativeTime.svelte';
	import { safeSrc } from '../../safe.ts';
	import { postTime } from './adapt.ts';
	import type { FitPost, ReadPost } from './types.ts';

	// A card that shows a post rather than embedding one. It fills whatever box it is given and
	// never scrolls: the layout follows the box's shape (container queries), and the text sizes
	// itself to the room it is left, from the box and the post's length alone (no measuring).
	let {
		post,
		read,
		showAuthor = false,
		look = 'auto'
	}: {
		post: FitPost;
		read: ReadPost;
		/** Someone else's post keeps its author; the owner's own latest post does not need one. */
		showAuthor?: boolean;
		/** `quote` sets the words first, `media` lets a photo carry the card at every shape. */
		look?: string;
	} = $props();

	let down: { x: number; y: number } | undefined;
	const text = $derived(post.text.trim());
	const when = $derived(postTime(post));
	// What the type scale needs to know: how much there is to set, and the longest word (which
	// must still fit on a line). A line break costs about a third of a line.
	const length = $derived(Math.max(8, [...text].length + (text.match(/\n+/g)?.length ?? 0) * 12));
	const word = $derived(
		Math.min(24, Math.max(4, ...text.split(/\s+/).map((part) => [...part].length)))
	);
	const gallery = $derived(post.embeds?.find((embed) => embed.type === 'images'));
	const total = $derived(gallery?.images.length ?? 0);
	// Words first: photos become one line under the text, like any other attachment.
	const images = $derived(look === 'quote' && text ? [] : (gallery?.images.slice(0, 4) ?? []));
	const attachment = $derived.by(() => {
		if (post.sensitive) return { kind: 'note', title: 'Media is on Bluesky' };
		if (gallery && !images.length) {
			return {
				kind: 'photos',
				title: `${total} photo${total > 1 ? 's' : ''}`,
				thumb: gallery.images[0]?.src
			};
		}
		for (const embed of post.embeds ?? []) {
			if (embed.type === 'video') {
				return { kind: 'video', title: embed.alt || 'Video', thumb: embed.poster };
			}
			if (embed.type === 'external') {
				return {
					kind: 'link',
					title: embed.title || embed.uri,
					thumb: embed.image,
					source: URL.parse(embed.uri)?.hostname
				};
			}
			if (embed.type === 'quote' && embed.post) {
				return {
					kind: 'quote',
					title: embed.post.text,
					thumb: embed.post.author.avatar,
					lead: embed.post.author.name
				};
			}
			if (embed.type === 'record') return { kind: 'link', title: embed.title, thumb: embed.image };
		}
	});
	const preview = $derived(text.length > 100 ? `${text.slice(0, 100)}…` : text);
	const photos = $derived(total ? `, ${total} photo${total > 1 ? 's' : ''}` : '');
	const muted = 'text-base-500 dark:text-base-400 accent:text-accent-950/70';
</script>

{#snippet mark()}
	<svg class="mark" viewBox="0 0 24 24" fill="currentColor" role="img" aria-label="Bluesky">
		<path d={siBluesky.path} />
	</svg>
{/snippet}

<button
	type="button"
	class="post focus-visible:outline-accent-500 cursor-pointer rounded-[inherit] text-left focus-visible:outline-2 focus-visible:-outline-offset-2"
	aria-haspopup="dialog"
	aria-label={`Read ${post.author.name}’s post${photos}: ${preview || gallery?.images[0]?.alt || attachment?.title || 'Post'}`}
	onpointerdown={(event) => (down = { x: event.clientX, y: event.clientY })}
	onpointercancel={() => (down = undefined)}
	onclick={(event) => {
		// A native swipe cancels the pointer. Ignore mouse drags as well, but keep keyboard clicks.
		if (event.detail && (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8))
			return;
		read(post, event.currentTarget);
	}}
>
	<div
		class={['frame', images.length > 0 && 'photo', !text && 'no-text', look === 'media' && 'fill']}
		style="--n: {length}; --word: {word}"
	>
		{#if images.length}
			<div class="media">
				<div class="tiles" data-count={images.length}>
					{#each images as image (image.src)}
						<img src={safeSrc(image.src)} alt={image.alt} loading="lazy" draggable="false" />
					{/each}
				</div>
				{#if total > 1}
					<span class="count single" aria-hidden="true">+{total - 1}</span>
					{#if total > images.length}
						<span class="count mosaic" aria-hidden="true">+{total - images.length}</span>
					{/if}
				{/if}
			</div>
		{/if}
		<div class="body">
			{#if showAuthor}
				<div class="byline">
					{#if post.author.avatar}
						<img class="avatar" src={safeSrc(post.author.avatar)} alt="" loading="lazy" />
					{/if}
					<span class="name">{post.author.name}</span>
					<span class={['handle', muted]}>@{post.author.handle}</span>
					{#if when}
						<span class={['when', muted]}><RelativeTime date={when} locale="en-US" /></span>
					{/if}
					<span class={['brand', muted]}>{@render mark()}</span>
				</div>
			{/if}
			{#if text}
				<div class="fit"><p class="text">{text}</p></div>
			{/if}
			{#if attachment}
				<div class="attachment">
					{#if attachment.thumb}
						<span class="thumb">
							<img src={safeSrc(attachment.thumb)} alt="" loading="lazy" draggable="false" />
							{#if attachment.kind === 'video'}
								<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
									<path d="M8 5.5v13l11-6.5z" />
								</svg>
							{/if}
						</span>
					{/if}
					<span class="lines">
						<span class="title">
							{#if attachment.lead}<b>{attachment.lead}</b>{/if}
							{attachment.title}
						</span>
						{#if attachment.source}
							<span class={['source', muted]}>{attachment.source}</span>
						{/if}
					</span>
				</div>
			{/if}
			{#if !showAuthor}
				<div class={['meta', muted]}>
					{@render mark()}
					{#if when}<RelativeTime date={when} locale="en-US" />{/if}
				</div>
			{/if}
		</div>
	</div>
</button>

<style>
	.post {
		container: post / size;
		display: block;
		width: 100%;
		height: 100%;
		color: inherit;
		text-decoration: none;
	}
	.frame {
		--pad: 0.75rem;
		position: relative;
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
	}
	.body {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.5rem;
		min-width: 0;
		min-height: 0;
		padding: var(--pad);
	}

	/* The text takes the room that is left and sets itself to it, from the box (W wide, H high)
	   and the post's length (n characters) alone. Type of size s sets about W / (0.56 * s)
	   characters a line, on lines 1.12 * s + 4px high. Allowing a tenth for ragged line ends and
	   one spare line, the text fits when (0.616 * n * s / W + 1) * (1.12 * s + 4px) <= H. The
	   size is the root of that, in units of W: lengths become plain numbers through
	   tan(atan2()), which every current browser has (unlike dividing one length by another). */
	.fit {
		container-type: size;
		display: flex;
		flex: 1;
		flex-direction: column;
		justify-content: safe center;
		min-height: 0;
	}
	.text {
		margin: 0;
		overflow: hidden;
		white-space: pre-line;
		overflow-wrap: anywhere;
		text-wrap: pretty;
		letter-spacing: -0.01em;
		font-size: 1rem;
		line-height: calc(1.12em + 0.25rem);
		max-height: 100%;
		max-height: round(down, 100%, 1lh);
	}
	@supports (font-size: calc(1cqw * sqrt(tan(atan2(1px, 1px))))) and (height: round(down, 1lh, 1px)) {
		.text {
			--min: 0.8125rem;
			/* Never taller than the box holds a line of, nor wider than its longest word. */
			--max: min(5.5rem, 62cqh, 26cqw, 100cqw / (var(--word) * 0.6));
			--r: tan(atan2(100cqh, 100cqw));
			--u: tan(atan2(0.25rem, 100cqw));
			--a: calc(0.69 * var(--n));
			--b: calc(0.616 * var(--n) * var(--u) + 1.12);
			--lines: round(down, tan(atan2(100cqh, 1lh)) + 0.02, 1);
			/* Short posts are set like a quote, long ones like body text. */
			font-weight: clamp(400, 640 - var(--n) * 1.6, 600);
			font-size: clamp(
				var(--min),
				100cqw *
					(sqrt(var(--b) * var(--b) + 4 * var(--a) * max(0, var(--r) - var(--u))) - var(--b)) /
					(2 * var(--a)),
				var(--max)
			);
			/* At the smallest size a long post ends at a whole line, with an ellipsis. */
			max-height: calc(var(--lines) * 1lh);
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: var(--lines);
			line-clamp: var(--lines);
		}
	}

	/* Keep more than one short word per line on the narrowest portraits. */
	@container post (aspect-ratio < 0.6) and (width < 15rem) {
		.text {
			--max: min(22.5cqw, 100cqw / (var(--word) * 0.6));
			text-wrap: balance;
		}
		.frame:not(.photo) .body:not(:has(.attachment)) .text {
			line-height: max(1.3em, 1.12em + 0.25rem);
		}
	}

	.meta,
	.byline {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.375rem;
		min-width: 0;
		font-size: 0.75rem;
		line-height: 1.25rem;
	}
	.mark {
		flex: none;
		width: 0.875rem;
		height: 0.875rem;
	}
	.avatar {
		flex: none;
		width: 1.25rem;
		height: 1.25rem;
		border-radius: 999px;
		object-fit: cover;
	}
	.name {
		flex: 0 1 auto;
		overflow: hidden;
		font-size: 0.8125rem;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.handle {
		display: none;
		flex: 0 100 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.when {
		flex: none;
	}
	.brand {
		display: flex;
		flex: none;
		margin-left: auto;
	}

	/* A link card, quote or video: a thumbnail and a line. */
	.attachment {
		display: flex;
		flex: none;
		align-items: center;
		align-self: flex-start;
		gap: 0.5rem;
		min-width: 0;
		max-width: 100%;
		padding: 0.25rem;
		border-radius: 0.75rem;
		background: color-mix(in srgb, currentColor 7%, transparent);
	}
	.thumb {
		position: relative;
		display: grid;
		flex: none;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		overflow: hidden;
		border-radius: 0.5rem;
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
		width: 60%;
		height: 60%;
		color: white;
		filter: drop-shadow(0 0 2px rgb(0 0 0 / 0.6));
	}
	.lines {
		display: flex;
		flex-direction: column;
		min-width: 0;
		padding-right: 0.375rem;
		font-size: 0.75rem;
		line-height: 1.3;
	}
	.title,
	.source {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.title b {
		font-weight: 600;
	}
	.source {
		display: none;
	}

	/* Photos. The media box lays its own pictures out by its own shape. */
	.media {
		container: media / size;
		position: relative;
		flex: none;
		overflow: hidden;
	}
	.tiles {
		display: grid;
		gap: 2px;
		width: 100%;
		height: 100%;
	}
	.tiles img {
		display: block;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
		object-fit: cover;
	}
	.tiles[data-count='2'],
	.tiles[data-count='3'],
	.tiles[data-count='4'] {
		grid-template-rows: 1fr 1fr;
		grid-template-columns: 1fr 1fr;
	}
	.tiles[data-count='2'] img,
	.tiles[data-count='3'] img:first-child {
		grid-row: span 2;
	}
	.tiles[data-count='3'] {
		grid-template-columns: 3fr 2fr;
	}
	.count {
		position: absolute;
		top: 0.625rem;
		right: 0.625rem;
		padding: 0.125rem 0.5rem;
		border-radius: 999px;
		background: rgb(0 0 0 / 0.65);
		color: white;
		font-size: 0.8125rem;
		font-weight: 600;
		line-height: 1.25rem;
	}
	.single {
		display: none;
	}
	@container media (aspect-ratio >= 2) {
		.tiles[data-count='3'],
		.tiles[data-count='4'] {
			grid-template: 1fr / none;
			grid-auto-flow: column;
			grid-auto-columns: 1fr;
		}
		.tiles[data-count='3'] img:first-child {
			grid-row: auto;
		}
	}
	@container media (aspect-ratio < 0.8) {
		.tiles[data-count='3'] {
			grid-template-columns: 1fr 1fr;
			grid-template-rows: 3fr 2fr;
		}
		.tiles[data-count='2'] img {
			grid-row: auto;
			grid-column: span 2;
		}
		.tiles[data-count='3'] img:first-child {
			grid-row: auto;
			grid-column: span 2;
		}
	}
	/* Too small for a mosaic: the first picture and how many there are. */
	@container post (width <= 11rem) and (height <= 11rem) {
		.tiles {
			display: block;
		}
		.tiles img:not(:first-child) {
			display: none;
		}
		.mosaic {
			display: none;
		}
		.single {
			display: block;
		}
	}

	/* Tall and narrow (the base case): media above the text. */
	.photo .media {
		height: min(125cqw, 62cqh);
	}

	/* Wide and short: text beside the media. */
	@container post (aspect-ratio >= 1.8) {
		.photo {
			flex-direction: row-reverse;
		}
		.photo .media {
			width: min(125cqh, 50cqw);
			height: 100%;
		}
		.photo .handle {
			display: none;
		}
	}

	/* Everything in between, and any photo without text: the picture carries the card and the
	   text sits over its bottom edge. */
	@container post (aspect-ratio > 0.7) and (aspect-ratio < 1.8) {
		.photo .media {
			position: absolute;
			inset: 0;
			height: auto;
		}
		.photo .body {
			position: relative;
			flex: none;
			gap: 0.25rem;
			margin-top: auto;
			padding-top: calc(var(--pad) * 3);
			background: linear-gradient(to top, rgb(0 0 0 / 0.8), rgb(0 0 0 / 0.5) 55%, transparent);
			color: white;
		}
		.photo .fit {
			container-type: normal;
			display: block;
			flex: none;
		}
		.photo .text {
			max-height: none;
			font-weight: 500;
			font-size: clamp(0.9375rem, min(5.2cqw, 7cqh), 1.75rem);
			-webkit-line-clamp: 3;
			line-clamp: 3;
		}
		.photo :is(.meta, .handle, .when, .brand) {
			color: rgb(255 255 255 / 0.8);
		}
	}
	/* Media first: the overlay layout at every shape. */
	.photo.fill {
		flex-direction: column;
	}
	.photo.fill .media {
		position: absolute;
		inset: 0;
		width: auto;
		height: auto;
	}
	.photo.fill .body {
		position: relative;
		flex: none;
		gap: 0.25rem;
		margin-top: auto;
		padding-top: calc(var(--pad) * 3);
		background: linear-gradient(to top, rgb(0 0 0 / 0.8), rgb(0 0 0 / 0.5) 55%, transparent);
		color: white;
	}
	.photo.fill .fit {
		container-type: normal;
		display: block;
		flex: none;
	}
	.photo.fill .text {
		max-height: none;
		font-weight: 500;
		font-size: clamp(0.8125rem, min(5.2cqw, 7cqh), 1.75rem);
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}
	.photo.fill :is(.meta, .handle, .when, .brand) {
		color: rgb(255 255 255 / 0.8);
	}
	.photo.no-text {
		flex-direction: column;
	}
	.photo.no-text .media {
		position: absolute;
		inset: 0;
		width: auto;
		height: auto;
	}
	/* Keep faces near the upper third in view, even on a very wide crop. */
	.photo.no-text img:not(.avatar) {
		object-position: 50% 30%;
	}
	.photo.no-text .body {
		position: relative;
		flex: none;
		margin-top: auto;
		padding-top: calc(var(--pad) * 3);
		background: linear-gradient(to top, rgb(0 0 0 / 0.7), transparent);
		color: white;
	}
	.photo.no-text :is(.meta, .handle, .when, .brand) {
		color: rgb(255 255 255 / 0.8);
	}

	/* Tiny: hint at the caption without obscuring the subject. */
	@container post (max-width: 14rem) and (max-height: 14rem) {
		.photo .text {
			font-size: 0.8125rem;
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
	}

	/* Room to breathe. */
	@container post (min-width: 15rem) and (min-height: 15rem) {
		.frame {
			--pad: 1rem;
		}
	}
	@container post (min-width: 15rem) and (min-height: 17rem) {
		.thumb {
			width: 2.75rem;
			height: 2.75rem;
		}
		.lines {
			font-size: 0.8125rem;
		}
		.title {
			font-weight: 500;
		}
		.source {
			display: block;
			font-size: 0.75rem;
		}
	}
	@container post (min-width: 22rem) {
		.handle {
			display: block;
		}
	}
	@container post (min-width: 30rem) and (min-height: 20rem) {
		.frame {
			--pad: 1.5rem;
		}
	}
</style>
