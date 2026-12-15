<script lang="ts">
	import { marked } from 'marked';
	import type { Snippet } from 'svelte';
	import { Icon, Modal } from '@atmo-dev/kit';
	import { Maximize2 } from '@sketchyicons/svelte';
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { watchPreview } from './preview.ts';
	import { cn } from '../../cn.ts';
	import type { CardData } from '../../context.ts';
	import { lookOf } from '../../look.ts';
	import { cellStyle } from '../../safe.ts';
	import { sanitize } from '../../sanitize.ts';
	import { textAlignClasses, textSizeClasses, verticalAlignClasses } from './styles.ts';

	let { data, field, editing }: CardViewProps<CardData> & { field?: Snippet } = $props();
	const settings = $derived(data?.settings ?? {});
	const text = $derived(String(settings.text ?? ''));
	const look = $derived(lookOf(settings, 'text'));
	const renderer = new marked.Renderer();
	renderer.link = ({ href, title, text }) =>
		`<a target="_blank" href="${href}" title="${title ?? ''}">${text}</a>`;

	// Like PostCard, estimate from the amount of copy, longest word and box shape before hydration.
	const scale = $derived.by(() => {
		if (look !== 'display' || text.length > 360) return;
		const copy = text
			.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
			.replace(/[*_`]/g, '')
			.trim();
		const word = Math.max(3, ...copy.split(/\s+/).map((part) => [...part].length));
		const length = Math.max(5, [...copy].length + 10 * (copy.match(/\n/g)?.length ?? 0));
		return { length, word };
	});
	let box = $state<HTMLDivElement>();
	let copy = $state<HTMLDivElement>();
	let trigger = $state<HTMLButtonElement>();
	let overflow = $state(false);
	let open = $state(false);
	// Kit carries the palette through its portal, but a site can override the document scheme.
	const scheme = $derived.by(() => {
		const site = open && box?.closest('[data-atmo-site]');
		return (
			site &&
			(site.classList.contains('dark') ? 'dark' : site.classList.contains('light') ? 'light' : '')
		);
	});
	let down: { x: number; y: number } | undefined;
	const expandable = $derived(!editing && !field && (overflow || open));
	$effect(() => {
		if (field || !box || !copy) return;
		// Recheck on content changes even if the new paragraph is the same height.
		if (!text) {
			overflow = false;
			return;
		}
		return watchPreview(box, copy, !!scale || look === 'quote', (value) => (overflow = value));
	});
	function read(event: MouseEvent) {
		if (!expandable || !down || event.defaultPrevented || !(event.target instanceof Element))
			return;
		if (event.target.closest('a, button, input, video, audio, summary')) return;
		if (
			Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8 ||
			window.getSelection()?.isCollapsed === false
		)
			return;
		open = true;
	}
</script>

{#snippet content()}
	{#if look === 'code'}{text}{:else}{@html sanitize(
			marked.parse(text, { renderer }) as string
		)}{/if}
{/snippet}

<!-- The sibling button handles keyboard activation. Delegating surface clicks leaves links and text selection intact. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
	class="type-frame"
	data-treatment={look}
	class:expandable
	onpointerdown={(event) => (down = { x: event.clientX, y: event.clientY })}
	onpointercancel={() => (down = undefined)}
	onclick={read}
>
	<div
		bind:this={box}
		class:preview={!field}
		class={cn(
			'text-card prose dark:prose-invert prose-neutral prose-sm prose-a:no-underline prose-a:text-accent-600 dark:prose-a:text-accent-400 accent:prose-a:text-accent-950 accent:prose-a:underline accent:prose-p:text-base-900 prose-p:first:mt-0 prose-p:last:mb-0 prose-headings:first:mt-0 prose-headings:last:mb-0 inline-flex h-full w-full max-w-none rounded-xl text-lg',
			field && 'overflow-auto',
			textAlignClasses[settings.textAlign],
			verticalAlignClasses[settings.verticalAlign ?? 'top'],
			textSizeClasses[settings.textSize ?? 0]
		)}
	>
		<div
			bind:this={copy}
			class="copy"
			inert={editing && !field}
			class:fit={!!scale}
			style={cellStyle({ '--letters': scale?.length, '--word': scale?.word })}
		>
			{#if field}
				{@render field()}
			{:else}
				{@render content()}
			{/if}
		</div>
	</div>
	{#if expandable}
		<button
			type="button"
			class="expand"
			aria-label="Read full text"
			aria-haspopup="dialog"
			bind:this={trigger}
			onclick={() => (open = true)}
		>
			<Icon img={Maximize2} size={16} />
		</button>
	{/if}
</div>

{#if expandable}
	<Modal
		bind:open
		title={look === 'code' ? 'Code' : 'Full text'}
		aria-describedby={undefined}
		class={[
			scheme,
			'flex max-w-[42rem] flex-col overflow-hidden p-0 sm:p-0 [&>header]:mx-5 [&>header]:mt-3 [&>header]:mb-0 [&>header]:justify-end [&>header>div]:sr-only'
		]}
		onCloseAutoFocus={(event) => {
			event.preventDefault();
			trigger?.focus({ preventScroll: true });
		}}
	>
		<div
			tabindex="-1"
			data-autofocus
			class="reader overflow-y-auto overscroll-contain px-6 pb-7 outline-none sm:px-9 sm:pb-9"
			data-treatment={look}
		>
			<div
				class={cn(
					'copy prose prose-neutral dark:prose-invert prose-p:first:mt-0 prose-p:last:mb-0 max-w-none text-lg',
					textAlignClasses[settings.textAlign],
					textSizeClasses[settings.textSize ?? 0]
				)}
			>
				{@render content()}
			</div>
		</div>
	</Modal>
{/if}

<style>
	.type-frame {
		position: relative;
		container-type: size;
		width: 100%;
		height: 100%;
	}
	.text-card {
		padding: min(1.25rem, 10cqh) min(1.5rem, 9cqw);
	}
	.preview {
		overflow: clip;
		animation: none;
	}
	@media (scripting: none) {
		.preview {
			overflow: auto;
		}
	}
	.preview .copy {
		height: fit-content;
	}
	.expandable {
		cursor: pointer;
	}
	.expandable .preview {
		mask-image: linear-gradient(black calc(100% - min(3.5rem, 45cqh)), transparent 100%);
	}
	.expand {
		position: absolute;
		bottom: 0.45rem;
		right: 0.45rem;
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		color: inherit;
		background: var(--c-bg, var(--theme-page-bg));
		box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 20%, transparent);
		cursor: pointer;
	}
	.expand:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
	.reader {
		container-type: inline-size;
	}
	.reader .copy {
		line-height: calc(1.2em + 0.5rem);
	}
	.reader[data-treatment='display'] .copy {
		font-weight: 600;
		letter-spacing: -0.02em;
	}
	.copy :global(table) {
		table-layout: fixed;
	}
	.copy {
		min-width: 0;
		width: 100%;
		overflow-wrap: anywhere;
	}
	.copy :global(pre) {
		white-space: pre-wrap;
	}
	.fit {
		font-family: var(--theme-font-heading, inherit);
		font-weight: var(--theme-heading-weight, 650);
		letter-spacing: -0.035em;
		line-height: 1.08;
		text-wrap: balance;
		/* The authored size remains the floor, including on browsers without CSS math. */
		font-size: max(
			1em,
			min(
				6rem,
				62cqh,
				135cqw / var(--word),
				80cqw * sqrt(tan(atan2(100cqh, 100cqw)) / var(--letters))
			)
		);
	}
	[data-treatment='quote'] .copy {
		font-family: ui-serif, Georgia, serif;
		font-size: clamp(1em, 10cqw, 1.22em);
		font-style: italic;
		line-height: 1.3;
		text-wrap: pretty;
	}
	[data-treatment='quote'] .copy::before {
		content: '“';
		display: block;
		font-size: 2.8em;
		line-height: 0.75;
		height: 0.54em;
	}
	.type-frame[data-treatment='note'] {
		background:
			linear-gradient(
					135deg,
					transparent 49%,
					color-mix(in srgb, currentColor 18%, transparent) 50%
				)
				right bottom / 1.5rem 1.5rem no-repeat,
			color-mix(in srgb, #f8cb46 18%, transparent);
	}
	[data-treatment='note'] .text-card {
		line-height: 1.75;
	}
	[data-treatment='note'] .copy :global(p) {
		background: repeating-linear-gradient(
			transparent 0 calc(1.75em - 1px),
			color-mix(in srgb, currentColor 12%, transparent) calc(1.75em - 1px) 1.75em
		);
	}
	[data-treatment='code'] .copy {
		font-family: var(--theme-font-mono, ui-monospace), monospace;
		font-size: 0.88em;
		line-height: 1.55;
		white-space: pre-wrap;
		tab-size: 2;
	}
	[data-treatment='highlight'] .copy :global(p) {
		display: inline;
		box-decoration-break: clone;
		background: linear-gradient(
			transparent 46%,
			color-mix(in srgb, currentColor 16%, transparent) 46% 95%,
			transparent 95%
		);
		font-weight: 600;
	}
	[data-treatment='highlight'] .copy :global(p + p)::before {
		content: '\A\A';
		white-space: pre;
	}
</style>
