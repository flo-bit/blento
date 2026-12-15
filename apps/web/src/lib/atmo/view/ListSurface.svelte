<script lang="ts">
	// List rows that don't use BaseCard share its theme roles, not its fixed-height
	// layout. Keep the original row untouched when no surface was requested.
	import type { Snippet } from 'svelte';
	import type { Leaf } from '#lib/page/types.ts';

	let {
		leaf,
		editing = false,
		children
	}: {
		leaf: Leaf | null;
		editing?: boolean;
		children: Snippet;
	} = $props();
	let kind = $derived(leaf?.item.cardType ?? '');
	let color = $derived(leaf?.item.color);
	let link = $derived(kind === 'link' || kind === 'vcard');
	// Explicit single-icon Looks already fill their row. Keep the legacy inset
	// for Auto circles and the padding that surrounds a group of separate links.
	let socialRow = $derived(
		kind === 'bigsocial' && leaf?.body.kind === 'card' && leaf.item.cardData.look
	);
	let surface = $derived(color === 'transparent' || color === 'base' ? color : 'accent');
	// Links already have a plain card. A button without a card uses the theme's
	// own button (just like a transparent button card in Grid).
	let paint = $derived(
		color &&
			!(socialRow && color === 'base') &&
			(link
				? color !== 'base'
				: color !== 'transparent' && ['button', 'text', 'section', 'bigsocial'].includes(kind))
	);
</script>

{#if paint}
	<!-- eslint-disable page/safe-attributes -- leaf.style is built by nodeColor() from Kit's validated palette variables, never raw CSS from the record. -->
	<div
		data-theme-scope
		data-card-surface={surface}
		style={leaf?.style}
		class={[
			'card list-surface rounded-card min-w-0',
			surface === 'accent' && color !== 'accent' && color,
			kind === 'text' && (editing ? 'px-3 py-1' : 'min-h-16 px-5 py-4'),
			kind === 'section' && (editing ? 'px-1 py-2' : 'px-5 py-4'),
			kind === 'bigsocial' && !socialRow && (editing ? 'py-2' : 'px-5 py-2')
		]}
	>
		{@render children()}
	</div>
	<!-- eslint-enable page/safe-attributes -->
{:else}
	{@render children()}
{/if}

<style>
	.list-surface {
		color: var(--c-text);
		box-shadow: var(--blento-shadow-card, none);
	}
	/* Don't paint the native row over a chosen surface, even on hover. */
	.list-surface :global(:is(.row-card, .row-button)) {
		color: inherit;
		background: transparent;
		border: 0;
		box-shadow: none;
	}
	.list-surface :global(a:is(.row-card, .row-button):hover) {
		background-color: color-mix(in srgb, currentColor 6%, transparent);
	}
	.list-surface :global(.row-card > span) {
		color: inherit;
	}
	.list-surface :global(.row-card > span + span) {
		opacity: 0.75;
	}
	.list-surface :global(.prose) {
		color: var(--c-body);
		--tw-prose-headings: var(--c-heading);
		--tw-prose-bold: var(--c-heading);
		--tw-prose-bullets: currentColor;
		--tw-prose-counters: currentColor;
	}
	.list-surface :global(.prose a) {
		color: var(--c-link);
		text-decoration: underline;
	}
	.list-surface :global(:is(h2, .section-card)) {
		color: var(--c-heading);
	}
</style>
