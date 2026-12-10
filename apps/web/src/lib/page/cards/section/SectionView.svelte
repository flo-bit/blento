<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { CardData } from '../../context.ts';
	import { textAlignClasses, textSizeClasses, verticalAlignClasses } from './styles.ts';

	let { data }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
</script>

<div
	class={[
		'section-card line-clamp-1 inline-flex h-full w-full rounded-md px-4 py-2 font-semibold',
		textAlignClasses[settings.textAlign as string],
		verticalAlignClasses[settings.verticalAlign ?? ('center' as string)],
		textSizeClasses[(settings.textSize ?? 1) as number]
	]}
>
	{settings.text}
</div>
