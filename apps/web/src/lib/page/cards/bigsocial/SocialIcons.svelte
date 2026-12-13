<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { Link } from '@sketchyicons/svelte';
	import type { Snippet } from 'svelte';
	import { platformsData, platformSvg } from '../../platforms.ts';
	import { getPageHost } from '../../context.ts';
	import { safeHref, cellStyle, imageSrc } from '../../safe.ts';
	import type { SocialGroup } from '../../social.ts';
	let {
		group,
		row = false,
		active,
		actions,
		onpick
	}: {
		group: SocialGroup;
		row?: boolean;
		active?: number;
		actions?: Snippet<[index: number, title: string]>;
		onpick?: (index: number, anchor: HTMLButtonElement) => void;
	} = $props();
	const host = getPageHost();
</script>

<div
	data-social-icons
	class={[
		'flex flex-wrap gap-2',
		row
			? 'min-h-14 items-center py-1'
			: 'icons h-full w-full overflow-y-auto p-[min(6cqw,6cqh,1.25rem)]',
		group.align === 'start'
			? 'justify-start'
			: group.align === 'end'
				? 'justify-end'
				: 'justify-center',
		group.verticalAlign === 'top'
			? 'content-start'
			: group.verticalAlign === 'bottom'
				? '[align-content:safe_flex-end]'
				: '[align-content:safe_center]'
	]}
>
	{#each group.links as link, i (i)}
		{@const platform = Object.hasOwn(platformsData, link.platform)
			? platformsData[link.platform]
			: undefined}
		{@const custom = imageSrc(link.image, host)}
		{@const title = platform?.title || link.href}
		{@const classes = [
			'grid shrink-0 cursor-pointer place-items-center transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transform-none [&_svg]:size-full [&_svg]:fill-current',
			custom ? 'rounded-lg' : 'bg-base-800 rounded-full text-white shadow-sm ring-1 ring-black/5',
			row ? 'size-11' : 'badge',
			!custom && 'p-[var(--pad,0.75rem)]'
		]}
		{@const color = cellStyle({
			'background-color': !custom && platform ? `#${platform.hex}` : undefined
		})}
		{#snippet glyph()}
			{#if custom}<img
					alt=""
					src={custom}
					class="size-full min-h-0 min-w-0 object-contain"
					draggable="false"
				/>
			{:else if platform}{@html platformSvg(link.platform)}{:else}<Icon
					img={Link}
					size={20}
					class="fill-none!"
				/>{/if}
		{/snippet}
		{#if onpick}
			<div class="relative shrink-0">
				<button
					type="button"
					data-icon-index={i}
					class={[
						...classes,
						'aria-expanded:outline-accent-500 aria-expanded:outline-2 aria-expanded:outline-offset-2'
					]}
					aria-haspopup="dialog"
					aria-expanded={i === active}
					aria-label="Edit icon {i + 1}: {title}"
					style={color}
					onclick={(event) => {
						event.stopPropagation();
						onpick?.(i, event.currentTarget);
					}}
				>
					{@render glyph()}
				</button>
				{@render actions?.(i, title)}
			</div>
		{:else}
			<a
				aria-label={title}
				{title}
				href={safeHref(link.href)}
				target="_blank"
				rel="noopener noreferrer"
				class={classes}
				style={color}
			>
				{@render glyph()}
			</a>
		{/if}
	{/each}
</div>

<style>
	.icons {
		container-type: size;
	}
	.badge {
		--diameter: clamp(2rem, min(30cqw, 40cqh), 3.25rem);
		--pad: calc(var(--diameter) * 0.25);
		width: var(--diameter);
		height: var(--diameter);
	}
</style>
