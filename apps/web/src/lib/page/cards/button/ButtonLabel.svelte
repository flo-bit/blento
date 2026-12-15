<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { ArrowUpRight, ArrowRight, Mail, Phone } from '@sketchyicons/svelte';
	import { buttonClass } from '../../components/Button.svelte';
	import { lookOf } from '../../look.ts';
	import { safeHref } from '../../safe.ts';

	let {
		settings,
		row = false,
		transparent = false,
		children
	}: {
		settings: Record<string, unknown>;
		row?: boolean;
		transparent?: boolean;
		children: Snippet;
	} = $props();
	const look = $derived(lookOf(settings, 'button'));
	const href = $derived(safeHref(settings.href) ?? '');
	const icon = $derived(
		href.startsWith('mailto:')
			? Mail
			: href.startsWith('tel:')
				? Phone
				: href.startsWith('http')
					? ArrowUpRight
					: ArrowRight
	);
	const description = $derived(String(settings.description ?? ''));
</script>

<span class={row ? 'flow' : 'box'}>
	<span class="stage">
		<span
			class={[
				'action',
				look === 'auto' &&
					(row
						? [buttonClass({ size: 'lg' }), 'row-button rounded-card w-full py-3']
						: ['button-label', transparent && 'button-pill bg-accent-400 rounded-2xl']),
				String(settings.text ?? '').length > 20 && 'long'
			]}
			data-action={look}
		>
			{#if look !== 'auto' && href}<Icon img={icon} size={19} />{/if}
			<span class="words">
				{@render children()}
				{#if description}<span class="detail">{description}</span>{/if}
			</span>
		</span>
	</span>
</span>

<style>
	.box,
	.flow {
		display: block;
		width: 100%;
		min-width: 0;
	}
	.box {
		container-type: size;
		height: 100%;
		overflow: auto;
	}
	.stage {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 100%;
	}
	.box .stage {
		padding: min(6cqh, 0.75rem) min(5cqw, 1rem);
	}
	.action {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.55em;
		max-width: 100%;
		font-family: var(--theme-font-heading, inherit);
		font-weight: var(--theme-heading-weight, 600);
		text-align: center;
		line-height: 1.18;
		white-space: normal;
	}
	.box .action {
		font-size: clamp(0.9375rem, min(10cqw, 27cqh), 1.5rem);
	}
	.box .long {
		font-size: clamp(0.875rem, min(7cqw, 20cqh), 1.125rem);
	}
	.flow .action {
		width: 100%;
	}
	.words {
		min-width: 0;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}
	.detail {
		display: block;
		font-family: var(--theme-font-body, inherit);
		margin-top: 0.3em;
		font-weight: 400;
		font-size: max(0.8125rem, 0.72em);
		line-height: 1.3;
	}
	.action:not([data-action='auto']),
	.button-pill {
		padding: 0.55em 0.9em;
		border-radius: var(--theme-button-radius, 1rem);
	}
	[data-action='filled'] {
		background: var(--primary, var(--theme-text, #18181b));
		color: var(--on-primary, var(--theme-page-bg, white));
	}
	[data-action='outline'] {
		box-shadow: inset 0 0 0 1.5px currentColor;
	}
	.action[data-action='minimal'] {
		padding-inline: 0;
	}
	@container (width < 165px) or (height < 58px) {
		.action:not([data-action='auto']),
		.button-pill {
			padding: 0.35em 0.5em;
		}
		.action :global(svg) {
			display: none;
		}
	}
</style>
