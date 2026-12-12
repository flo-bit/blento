<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { Link } from '@sketchyicons/svelte';
	import { platformsData, platformSvg } from '../../platforms.ts';
	import { safeHref, cellStyle } from '../../safe.ts';
	import type { SocialGroup } from '../../social.ts';
	let { group, row = false }: { group: SocialGroup; row?: boolean } = $props();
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
		{@const title = platform?.title || link.href}
		<a
			aria-label={title}
			{title}
			href={safeHref(link.href)}
			target="_blank"
			rel="noopener noreferrer"
			class={[
				'bg-base-800 grid shrink-0 place-items-center rounded-full text-white shadow-sm ring-1 ring-black/5 transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transform-none [&_svg]:size-full [&_svg]:fill-current',
				row ? 'size-11 p-3' : 'badge'
			]}
			style={cellStyle({ 'background-color': platform ? `#${platform.hex}` : undefined })}
		>
			{#if platform}{@html platformSvg(link.platform)}{:else}<Icon
					img={Link}
					size={20}
					class="fill-none!"
				/>{/if}
		</a>
	{/each}
</div>

<style>
	.icons {
		container-type: size;
	}
	.badge {
		--diameter: clamp(2rem, min(30cqw, 40cqh), 3.25rem);
		width: var(--diameter);
		height: var(--diameter);
		padding: calc(var(--diameter) * 0.25);
	}
</style>
