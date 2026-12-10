<script lang="ts">
	import { marked } from 'marked';
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { cn } from '../../cn.ts';
	import type { CardData } from '../../context.ts';
	import { sanitize } from '../../sanitize.ts';
	import { textAlignClasses, textSizeClasses, verticalAlignClasses } from './styles.ts';

	let { data }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});

	const renderer = new marked.Renderer();
	renderer.link = ({ href, title, text }) =>
		`<a target="_blank" href="${href}" title="${title ?? ''}">${text}</a>`;
</script>

<div
	class={cn(
		'text-card prose dark:prose-invert prose-neutral prose-sm prose-a:no-underline prose-a:text-accent-600 dark:prose-a:text-accent-400 accent:prose-a:text-accent-950 accent:prose-a:underline accent:prose-p:text-base-900 prose-p:first:mt-0 prose-p:last:mb-0 prose-headings:first:mt-0 prose-headings:last:mb-0 inline-flex h-full min-h-full w-full max-w-none overflow-x-hidden overflow-y-scroll rounded-xl px-6 py-5 text-lg',
		textAlignClasses?.[settings.textAlign as string],
		verticalAlignClasses[settings.verticalAlign as string],
		textSizeClasses[(settings.textSize ?? 0) as number]
	)}
>
	<span>{@html sanitize(marked.parse(settings.text ?? '', { renderer }) as string)}</span>
</div>
