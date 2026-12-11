<script lang="ts">
	import { safeLinkHref } from '@atmo-dev/kit/urls';
	import type { CardSection } from '../../sections.ts';
	import type { Item } from '../../types.ts';
	import { cellStyle } from '../../safe.ts';
	import { platformSvg, platformsData } from '../../platforms.ts';

	let { item, section }: { item: Item; section: CardSection } = $props();
	const data = $derived(item.cardData);
	const platform = $derived(platformsData[data.platform as string]);
</script>

<a
	id={item.id}
	href={safeLinkHref(data.href)}
	target="_blank"
	rel="noopener noreferrer"
	title={data.label ?? platform.title}
	class={[
		'flex items-center justify-center rounded-full [&_svg]:size-full [&_svg]:fill-white',
		section.compact ? 'size-11 p-3' : 'size-14 p-4'
	]}
	style={cellStyle({ 'background-color': `#${platform.hex}` })}
>
	{@html platformSvg(data.platform)}
	<span class="sr-only">{data.label ?? platform.title}</span>
</a>
