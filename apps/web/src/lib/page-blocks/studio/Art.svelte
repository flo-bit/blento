<script module lang="ts">
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	import type { Leaf } from '#lib/page/types.ts';
	import type { Piece } from './scene.ts';
	export { typeField };
</script>

<script lang="ts">
	import { getPageHost } from '#lib/page/context.ts';
	import { cellStyle, imageSrc } from '#lib/page/safe.ts';
	import { frameStyle } from '#lib/page/image-frame.ts';
	import Artwork from '../stickers/Artwork.svelte';
	let {
		piece: p,
		leaf,
		editing = false
	}: { piece: Piece; leaf?: Leaf | null; editing?: boolean } = $props();
	const host = getPageHost();
	const data = $derived(leaf?.item.cardData);
	const src = $derived(imageSrc(leaf?.body.kind === 'image' ? leaf.body.src : data?.image, host));
	const alt = $derived(
		leaf?.body.kind === 'image' ? leaf.body.alt : typeof data?.alt === 'string' ? data.alt : ''
	);
	const text = $derived(typeof data?.text === 'string' ? data.text.slice(0, 500) : '');
</script>

<!-- The mirror sizes the layer with the same typography as published art, including a final empty line. -->
{#snippet typeField(piece: Piece, item: Leaf | null | undefined, attrs?: HTMLTextareaAttributes)}
	{@const raw = item?.item.cardData.text}
	{@const value = typeof raw === 'string' ? raw.slice(0, 500) : ''}
	<span class="type invisible" aria-hidden="true" data-face={piece.face}>
		{value.endsWith('\n') ? `${value}\u200b` : value || 'Type here'}
	</span>
	{#if attrs}
		<textarea
			data-piece={piece.key}
			aria-label={attrs['aria-label']}
			onfocus={attrs.onfocus}
			onclick={attrs.onclick}
			oninput={attrs.oninput}
			onkeydown={attrs.onkeydown}
			class="type absolute inset-0 h-full w-full resize-none overflow-hidden border-0 bg-transparent p-0 outline-none placeholder:text-current"
			data-face={piece.face}
			style:color={piece.color}
			maxlength="500"
			placeholder="Type here"
			{value}></textarea>
	{/if}
{/snippet}

{#if p.kind === 'photo'}
	{#if p.sticker && leaf && data?.href === p.sticker.uri}
		<span class="block aspect-square"><Artwork {leaf} ref={p.sticker} {editing} /></span>
	{:else if src}
		{@const crop = frameStyle(data?.imageFrame)}
		<span class="block overflow-hidden">
			<img
				{src}
				{alt}
				decoding="async"
				draggable="false"
				class={['block h-auto w-full object-cover', crop && 'atmo-framed-image']}
				style={cellStyle(crop ?? {})}
			/>
		</span>{:else if editing}<span class="block aspect-square bg-zinc-400/20"></span>{/if}
{:else if p.kind === 'type'}
	<span class="type" data-face={p.face} style:color={p.color}>
		{text || (editing ? 'Type here' : '')}
	</span>
{:else if p.kind === 'heart'}
	<svg viewBox="0 0 100 90" aria-hidden="true" fill={p.color}>
		<path d="M50 88Q0 51 0 27C0 -2 32 -9 50 14C68 -9 100 -2 100 27Q100 51 50 88Z" />
	</svg>
{:else}
	<span class="shape" data-kind={p.kind} style:background={p.color}></span>
{/if}

<style>
	.type {
		display: block;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		text-align: center;
		font:
			900 13cqw/1 Arial,
			sans-serif;
		letter-spacing: -0.055em;
	}
	[data-face='Editorial'] {
		font:
			italic 13cqw/1.04 Georgia,
			serif;
		letter-spacing: -0.045em;
	}
	[data-face='Typewriter'] {
		font:
			700 10cqw/1.15 'Courier New',
			monospace;
		letter-spacing: 0;
	}
	[data-face='Simple'] {
		font:
			400 11cqw/1.12 Arial,
			sans-serif;
		letter-spacing: -0.025em;
	}
	.shape {
		display: block;
		aspect-ratio: 1;
	}
	[data-kind='disc'] {
		border-radius: 50%;
	}
	[data-kind='tape'] {
		aspect-ratio: 4;
		opacity: 0.76;
		clip-path: polygon(
			0 0,
			100% 0,
			98% 20%,
			100% 45%,
			98% 70%,
			100% 100%,
			0 100%,
			2% 78%,
			0 55%,
			2% 30%
		);
	}
	[data-kind='star'] {
		clip-path: polygon(
			50% 0,
			62% 36%,
			100% 36%,
			69% 59%,
			81% 96%,
			50% 73%,
			19% 96%,
			31% 59%,
			0 36%,
			38% 36%
		);
	}
	[data-kind='burst'] {
		clip-path: polygon(
			50% 0,
			59% 16%,
			75% 7%,
			75% 25%,
			93% 25%,
			84% 41%,
			100% 50%,
			84% 59%,
			93% 75%,
			75% 75%,
			75% 93%,
			59% 84%,
			50% 100%,
			41% 84%,
			25% 93%,
			25% 75%,
			7% 75%,
			16% 59%,
			0 50%,
			16% 41%,
			7% 25%,
			25% 25%,
			25% 7%,
			41% 16%
		);
	}
</style>
