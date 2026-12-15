<script lang="ts">
	import type { Snippet } from 'svelte';
	import { safeHref } from '../../safe.ts';
	import ButtonAction from './ButtonAction.svelte';
	import type { ButtonLook } from './looks.ts';
	let {
		look,
		settings,
		row = false,
		rowId,
		login,
		children
	}: {
		look: ButtonLook;
		settings: Record<string, unknown>;
		row?: boolean;
		rowId?: string;
		login?: () => void;
		children?: Snippet;
	} = $props();
	const label = $derived(String(settings.text || (row ? 'Link' : 'Click me')));
</script>

<span class="button-stage" class:row>
	<ButtonAction
		{look}
		{label}
		{rowId}
		{children}
		size={row ? 'wide' : 'grid'}
		description={String(settings.description ?? '')}
		href={safeHref(children || login ? undefined : settings.href || '#')}
		onclick={login}
	/>
</span>

<style>
	:global(.card[data-card-surface]):has(.button-stage) {
		--card-edge: 0px;
		background: transparent;
		border: 0;
		box-shadow: none;
	}
	:global(.card-inner):has(.button-stage) {
		overflow: visible;
	}
	.button-stage {
		--ink: var(--theme-text);
		--paper: var(--theme-page-bg);
		--pop: var(--theme-card-accent-bg);
		--on: var(--theme-card-accent-text);
		--tone: color-mix(in srgb, var(--theme-card-link) 70%, var(--ink));
		--focus: var(--theme-card-link);
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 0;
		width: 100%;
		height: 100%;
		container-type: size;
	}
	.row {
		height: auto;
		container-type: normal;
	}
	/* The card still scopes the site's palette and custom ramp. Paint the chosen
    surface on the action only, and use matching ink for text-only Looks. */
	:global(.card[data-card-surface='base']) .button-stage {
		--pop: var(--theme-card-bg);
		--on: var(--theme-card-text);
		--tone: var(--theme-text);
	}
	:global(.card[data-card-surface='accent']) .button-stage {
		--ink: var(--tone);
		--tone: color-mix(in srgb, var(--theme-card-link) 75%, var(--theme-text));
		--key: var(--pop);
		--key-ink: var(--on);
	}
	:global(.card:is([data-card-surface='accent'], [data-card-surface='base']))
		.button-stage
		:global(:is([data-action='classic'], [data-action='split'], [data-action='ticket'])) {
		background: var(--pop);
		color: var(--on);
	}
</style>
