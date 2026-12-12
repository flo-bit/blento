<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { CardData } from '../../context.ts';
	import { textAlignClasses, textSizeClasses, verticalAlignClasses } from './styles.ts';

	let { data }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
</script>

<div
	class={[
		'section-card [container-type:size] inline-flex h-full w-full rounded-md px-4 py-1 font-semibold',
		textAlignClasses[settings.textAlign as string],
		verticalAlignClasses[settings.verticalAlign ?? ('center' as string)],
		textSizeClasses[(settings.textSize ?? 1) as number]
	]}
>
	<!-- Clamp the text, not the flex container. Only add a line when its full height fits. -->
	<span
		class="line-clamp-1 min-w-0 wrap-anywhere [@container(height>=2lh)]:line-clamp-2 [@container(height>=3lh)]:line-clamp-3"
	>
		{settings.text}
	</span>
</div>
