<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HeaderLayout } from '#lib/page/header.ts';

	let {
		layout,
		profile,
		profileOnly = false,
		links,
		items = [],
		overlay = false
	}: {
		overlay?: boolean;
		layout: HeaderLayout;
		profile?: Snippet;
		profileOnly?: boolean;
		links?: Snippet;
		items?: { label: string }[];
	} = $props();
	const count = $derived(items.length);
	const collapse = $derived(
		count > 3 || items.reduce((total, item) => total + item.label.length, 0) > 22
	);
</script>

{#if profileOnly}
	<div class="masthead" data-profile-layout={layout}>
		{@render profile?.()}
	</div>
{:else if layout !== 'none' && (count || (profile && layout !== 'floating'))}
	<header class="masthead" class:overlay class:menu={!profile} data-layout={layout}>
		{#if layout !== 'floating'}{@render profile?.()}{/if}
		{#if count && links}
			{#if layout === 'floating' && collapse}
				<details>
					<summary>Menu</summary>
					{@render links()}
				</details>
			{:else}
				{@render links()}
			{/if}
		{/if}
	</header>
{/if}

<style>
	.masthead {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 1.25rem;
		padding: 2rem clamp(1.5rem, 5cqw, 3rem) 0.5rem;
		margin-inline: auto;
		max-width: 32rem;
		min-width: 0;
	}
	[data-layout='bar'] {
		justify-content: space-between;
	}
	.menu[data-layout='bar'] {
		justify-content: flex-end;
	}
	.menu:not([data-layout='floating']) {
		padding-top: 1.5rem;
	}
	.masthead[data-layout='classic'] :global(nav) {
		font-size: 0.875rem;
	}
	[data-profile-layout='rail'] {
		padding-inline: 2rem 1rem;
	}
	[data-profile-layout='center'] {
		justify-content: center;
		text-align: center;
	}
	.masthead[data-profile-layout='bar'] :global([data-profile]) {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		width: 100%;
	}
	[data-profile-layout='bar'] :global([data-profile] > :not(:first-child)) {
		grid-column: 2;
	}
	[data-profile-layout='bar'] :global(.profile-description) {
		grid-column: 2;
	}
	/* Without a picture the name and bio share a single column. */
	.masthead[data-profile-layout='bar'] :global([data-profile]:has(> .profile-name:first-child)) {
		display: flex;
		align-items: start;
	}
	.masthead[data-profile-layout='bar'] :global(.profile-name) {
		font-size: 1.375rem;
	}
	.masthead[data-profile-layout='bar'] :global(.profile-avatar) {
		width: 3rem;
		height: 3rem;
	}
	[data-layout='center'] {
		flex-direction: column;
		padding-top: 3rem;
		text-align: center;
	}
	[data-layout='center'] :global(nav) {
		justify-content: center;
	}
	[data-layout='rail'] {
		flex-direction: column;
		align-items: start;
		gap: 1.75rem;
	}
	@container wrapper (width >= 64rem) {
		.masthead {
			max-width: 56rem;
		}
		[data-layout='rail'] {
			padding-inline: 2rem 1rem;
			max-height: calc(100dvh - 5rem);
			flex-wrap: nowrap;
			overflow-y: auto;
		}
		[data-layout='rail'] :global(nav),
		[data-layout='rail'] :global([data-profile]) {
			flex-shrink: 0;
		}
		[data-layout='rail'] :global(nav) {
			flex-direction: column;
			align-items: start;
		}
	}
	[data-layout='floating'] {
		position: relative;
		margin-block: 1.5rem 0.75rem;
		z-index: 10;
		width: fit-content;
		max-width: calc(100% - 2rem);
		max-height: 60dvh;
		overflow: auto;
		padding: 0.5rem 1.25rem;
		border-radius: 1.5rem;
		background: var(--theme-page-bg, white);
		color: var(--theme-text, black);
		box-shadow:
			0 2px 6px #0001,
			0 8px 32px #0002,
			0 0 0 1px #0001;
	}
	[data-layout='floating'].overlay {
		position: absolute;
		top: 2.25rem;
		inset-inline: 0;
		margin-block: 0;
	}
	/* Let long first lines in compact Heroes clear the floating menu. */
	[data-layout='floating'].overlay
		+ :global(div > div:last-child > :first-child .story-feature.hero) {
		padding-top: max(6rem, var(--space));
	}
	summary {
		cursor: pointer;
		font-size: 0.875rem;
		line-height: 2rem;
		font-weight: 600;
		text-align: center;
	}
	.masthead :global(nav) {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.3rem 1.375rem;
		min-width: 0;
		max-width: 100%;
		font-size: 0.9375rem;
		font-weight: 500;
	}
	.masthead :global(nav :is(a, button)) {
		cursor: pointer;
		line-height: 2rem;
		overflow-wrap: anywhere;
		text-align: inherit;
		min-width: 0;
	}
	.masthead :global(nav :is(a, button):is([aria-current], :hover)) {
		text-decoration: underline;
		text-underline-offset: 0.35em;
		text-decoration-thickness: 0.1em;
	}
	@media (pointer: coarse) {
		summary,
		.masthead :global(nav :is(a, button)) {
			min-height: 44px;
			align-content: center;
		}
	}
	[data-layout='floating'] :global(nav) {
		justify-content: center;
	}
	.masthead :global([data-profile]) {
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		min-width: 0;
		max-width: 100%;
		align-items: start;
	}
	.masthead :global(.profile-avatar) {
		width: 7rem;
		height: 7rem;
	}
	.masthead :global(.profile-name) {
		font-size: 2rem;
		line-height: 1.1;
		letter-spacing: -0.03em;
	}
	.masthead :global(.profile-description) {
		max-width: min(100%, 32rem);
		overflow-wrap: anywhere;
	}
	[data-profile-layout='center'] :global([data-profile]),
	[data-layout='center'] :global([data-profile]) {
		align-items: center;
		width: 100%;
	}
	[data-profile-layout='center'] :global(.profile-name),
	[data-layout='center'] :global(.profile-name) {
		font-size: clamp(2rem, 5cqw, 3rem);
	}
	[data-layout='bar'] :global([data-profile]) {
		flex-direction: row;
		align-items: center;
	}
	[data-layout='bar'] :global(.profile-avatar) {
		width: 3rem;
		height: 3rem;
	}
	[data-layout='bar'] :global(.profile-name) {
		font-size: 1.375rem;
		width: auto;
	}
	@media (prefers-reduced-motion: no-preference) {
		:global([data-header-fade]) {
			animation: arrive 0.25s ease-out;
		}
	}
	@keyframes arrive {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
</style>
