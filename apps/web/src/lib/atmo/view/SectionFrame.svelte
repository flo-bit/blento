<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { SectionLook } from '#lib/page/section-look.ts';
	import { cellStyle } from '#lib/page/safe.ts';
	import { typeAttributes } from '#lib/page/typography.ts';
	import type { SectionPhoto } from '#lib/page/section-photo.ts';
	import { trackPlayer } from './tracks.ts';
	import PhotoPaper from './PhotoPaper.svelte';
	let {
		look: options,
		photo,
		editing = false,
		side = false,
		children
	}: {
		look?: SectionLook;
		photo?: SectionPhoto;
		editing?: boolean;
		side?: boolean;
		children: Snippet;
	} = $props();
	const look = $derived(options ?? (photo ? ({} as SectionLook) : undefined));
	const color = $derived(look?.color ?? '#f6dfbc');
	function foreground(hex: string) {
		const [r, g, b] = [1, 3, 5].map((i) => {
			const v = parseInt(hex.slice(i, i + 2), 16) / 255;
			return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff';
	}
</script>

{#if look}
	<div
		class="section-frame"
		data-play-audio={look.playAudio}
		{@attach !editing && look.playAudio ? trackPlayer(look.audioCover) : undefined}
		class:editing
		class:side
		data-width={look.width}
		data-space={look.space}
		data-surface={photo ? 'photo' : look.surface}
		data-ink={photo?.ink}
		data-corners={look.corners}
		data-texture={look.texture}
		data-gap-before={look.gapBefore}
		{...typeAttributes(look)}
		style={cellStyle({
			...(look.surface === 'solid' ? { '--paper': color, '--ink': foreground(color) } : {}),
			'--section-gap': look.gapBefore === undefined ? undefined : `${look.gapBefore}px`
		})}
	>
		{#if photo && !editing}<PhotoPaper {photo} />{/if}
		{@render children()}
	</div>
{:else}
	{@render children()}
{/if}

<style>
	.section-frame {
		--frame-pad: 1.5rem;
		--frame-edge: var(--frame-gutter);
		display: flow-root;
		min-width: 0;
		margin-inline: auto;
	}
	[data-width='narrow'] {
		max-width: 36rem;
	}
	.section-frame:not(.side):is([data-width='wide'], [data-width='full']) {
		width: var(--frame-width, 100cqw);
		margin-inline: calc((100% - var(--frame-width, 100cqw)) / 2);
	}
	[data-width='wide'] {
		--frame-width: min(80rem, 100cqw);
	}
	[data-width='full'] {
		--frame-edge: 0px;
	}
	[data-space='flush'] {
		--frame-pad: 0px;
	}
	[data-space='compact'] {
		--frame-pad: 0.625rem;
	}
	[data-space='airy'] {
		--frame-pad: clamp(2.5rem, 6cqw, 6rem);
	}
	/* The editor's section is the published wrapper: same box, same padding. Its controls
	   float over the page instead of adding room of their own. */
	.section-frame:is([data-space], [data-width], [data-surface], [data-texture], [data-corners])
		> :global(:is(div, section[data-section])) {
		padding-block: var(--frame-pad);
		padding-inline: var(--frame-edge);
	}
	.section-frame:not(.editing),
	.editing:is([data-surface], [data-texture]) > :global(section) {
		background: var(--frame-texture, none), var(--frame-bg, transparent);
		color: var(--frame-fg, inherit);
		border-radius: var(--frame-radius, 0);
	}
	.section-frame:not(.editing)[data-ink],
	.editing[data-ink] > :global(section) {
		position: relative;
		isolation: isolate;
	}
	[data-ink='dark'] {
		--frame-fg: #111;
		--backdrop: #fff;
	}
	[data-ink='light'] {
		--frame-fg: #fff;
		--backdrop: #111;
	}
	[data-texture] {
		--mark: color-mix(in srgb, currentColor 9%, transparent);
	}
	[data-texture='grid'] {
		--frame-texture:
			linear-gradient(to right, var(--mark) 1px, transparent 1px) center / 24px 24px,
			linear-gradient(to bottom, var(--mark) 1px, transparent 1px) center / 24px 24px;
	}
	[data-texture='dots'] {
		--frame-texture: radial-gradient(
				circle,
				color-mix(in srgb, currentColor 18%, transparent) 1px,
				transparent 1.25px
			)
			center / 16px 16px;
	}
	[data-texture='paper'] {
		--frame-texture:
			repeating-linear-gradient(5deg, transparent 0 3px, #ffffff0a 3px 4px),
			repeating-linear-gradient(93deg, #00000008 0 1px, transparent 1px 5px),
			repeating-linear-gradient(169deg, transparent 0 6px, #00000008 6px 7px);
	}
	[data-surface='solid'] {
		--frame-bg: var(--paper);
		--frame-fg: var(--ink);
	}
	:is([data-surface], [data-texture]):not([data-corners='square']):not([data-width='full']),
	[data-corners='round'] {
		--frame-radius: 1.6rem;
	}
	.section-frame[data-surface]:not([data-width='full']) {
		margin-block: 1rem;
	}
	/* Wide and Full can bleed past the page column, but their text keeps Normal's
	   gutters and responsive measure. A side rail already confines the frame. */
	.section-frame:is([data-width='wide'], [data-width='full']) > :global(.text-section) {
		--extra-width: calc(100% - var(--normal-column, var(--container-lg)));
		--frame-edge: calc(var(--frame-gutter) + max(0px, var(--extra-width) / 2));
	}
	@container wrapper (width >= 64rem) {
		.section-frame {
			--normal-column: var(--container-4xl);
		}
	}
	.section-frame.side {
		--normal-column: 100%;
	}
	/* A deliberate seam replaces the two automatic margins. Never overlap the page header.
	 * The following paper paints over the previous one, not over fixed editor tools. */
	.section-frame:has(+ :global(.section-frame[data-gap-before])) {
		margin-block-end: 0;
	}
	/* A flush or compact text row may end in a link. Leave an ink-free edge for the seam;
	 * Heroes already have internal padding, so keep their full bleed. */
	.section-frame:is([data-space='flush'], [data-space='compact']):has(
			+ :global(.section-frame[data-gap-before^='-'])
		):not(:has(:global([data-story='hero'])))
		> :global(:is(div, section[data-section]):last-child) {
		padding-block-end: max(var(--frame-pad), min(4cqw, 16px));
	}
	.section-frame[data-gap-before] {
		margin-block-start: max(0px, var(--section-gap));
	}
	:global(:is(.section-frame, div[id])) + .section-frame[data-gap-before] {
		position: relative;
		margin-block-start: max(-4cqw, var(--section-gap));
	}
</style>
