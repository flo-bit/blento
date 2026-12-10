<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, noAction, type CardData } from '../../context.ts';
	import { platformsData, platformSvg } from '../../platforms.ts';
	import { cellStyle, safeHref } from '../../safe.ts';

	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const qrOverlay = host.qr ?? noAction;
	const settings = $derived(data?.settings ?? {});

	const platform = $derived(settings.platform as string);
	const platformData = $derived(platformsData[platform]);

	// Color logic:
	// - base/transparent/undefined: background = brand color, icon = white
	// - other: background = that color (from BaseCard), icon = white
	const useBrandBackground = $derived(
		!data?.color || data.color === 'base' || data.color === 'transparent'
	);
	const brandColor = $derived(`#${settings.color}`);
</script>

<div
	class="flex h-full w-full items-center justify-center p-10"
	style={cellStyle({ 'background-color': useBrandBackground ? brandColor : undefined })}
>
	<div
		class="flex aspect-square max-h-full max-w-full items-center justify-center [&_svg]:size-full [&_svg]:max-w-60 [&_svg]:fill-white"
	>
		{@html platformSvg(platform)}
	</div>
</div>

{#if !isEditing}
	<a
		href={safeHref(settings.href)}
		target="_blank"
		rel="noopener noreferrer"
		use:qrOverlay={{
			context: {
				title: platformData?.title,
				icon: platformData?.svg,
				iconColor: platformData?.hex
			}
		}}
	>
		<div class="absolute inset-0 z-50"></div>
		<span class="sr-only">open {platformData?.title}</span>
	</a>
{/if}
