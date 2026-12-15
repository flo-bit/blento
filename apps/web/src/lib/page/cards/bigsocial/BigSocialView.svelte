<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, noAction, type CardData } from '../../context.ts';
	import { lookOf } from '../../look.ts';
	import { cellStyle, safeHref } from '../../safe.ts';
	import { brand, markColor, foreground } from './marks.ts';
	import SocialMark from './SocialMark.svelte';
	let {
		data,
		editing,
		rowId,
		compact = false
	}: Pick<CardViewProps<CardData>, 'data' | 'editing'> & {
		rowId?: string;
		compact?: boolean;
		node?: CardViewProps['node'];
		live?: unknown;
	} = $props();
	const qrOverlay = getPageHost().qr ?? noAction;
	const settings = $derived(data?.settings ?? {});
	const platform = $derived(brand(settings.platform));
	const look = $derived(lookOf(settings, 'bigsocial'));
	const circle = $derived(rowId !== undefined && look === 'auto');
	const identity = $derived(look === 'signature' || look === 'profile');
	const hex = $derived(markColor(settings.platform, settings.color));
	const authored = $derived(settings.title || (rowId ? settings.label : undefined));
	const title = $derived(platform?.title || authored || settings.href);
	const secondary = $derived(authored && authored !== title ? authored : undefined);
	const paint = $derived(
		!data?.color || data.color === 'base' || data.color === 'transparent' || circle
	);
	const backdrop = $derived(paint && (look === 'brand' || look === 'auto' || look === 'signature'));
</script>

<div
	class="destination"
	id={rowId}
	class:row={rowId !== undefined}
	class:circle
	class:compact
	data-social-look={look}
>
	<div
		class="face"
		class:identity
		class:backdrop
		class:shade={foreground(hex) === 'white' && foreground(hex, true) === 'black'}
		style={cellStyle({
			'--social-brand': `#${hex}`,
			'--social-icon': foreground(hex),
			'--social-text': foreground(hex, true)
		})}
	>
		<span class="mark"><SocialMark platform={settings.platform} image={settings.icon} /></span>
		{#if identity}
			<span class="caption">
				<strong>{title}</strong>{#if secondary}<span>{secondary}</span>{/if}
			</span>
			<svg
				class="arrow"
				viewBox="0 0 20 20"
				fill="none"
				stroke="currentColor"
				stroke-width="1.7"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="M4 16 16 4M5 4h11v11" />
			</svg>
		{/if}
	</div>
	{#if !editing}
		<a
			href={safeHref(settings.href)}
			target="_blank"
			rel="noopener noreferrer"
			title={secondary || title}
			use:qrOverlay={{
				context: { title: platform?.title ?? title, icon: platform?.svg, iconColor: platform?.hex }
			}}
		>
			<span class="sr-only">open {title}{secondary ? ` · ${secondary}` : ''}</span>
		</a>
	{/if}
</div>

<style>
	.destination {
		position: relative;
		container-type: size;
		width: 100%;
		height: 100%;
		border-radius: inherit;
	}
	.row {
		height: 80px;
		border-radius: var(--theme-card-radius, 1.25rem);
	}
	.row.compact {
		height: 64px;
	}
	.circle {
		width: 56px;
		height: 56px;
		border-radius: 50%;
	}
	.circle.compact {
		width: 44px;
		height: 44px;
	}
	.face {
		display: flex;
		width: 100%;
		height: 100%;
		align-items: center;
		justify-content: center;
		gap: max(14px, 8cqmin);
		border-radius: inherit;
		font-size: clamp(16px, 12cqmin, 20px);
		letter-spacing: -0.03em;
		line-height: 1.3;
	}
	.row:is([data-social-look='ink'], [data-social-look='profile']) .face {
		background: var(--c-bg, var(--theme-card-bg));
		color: var(--c-text, var(--theme-card-text));
	}
	[data-social-look='clear'] .face {
		color: var(--theme-text, inherit);
	}
	.backdrop {
		background: var(--social-brand);
		color: var(--social-icon);
	}
	.backdrop.identity {
		color: var(--social-text);
	}
	.backdrop.identity.shade {
		background: color-mix(in srgb, var(--social-brand) 76%, black);
		color: white;
	}
	.mark {
		width: clamp(24px, 48cqmin, 190px);
		aspect-ratio: 1;
		flex: none;
	}
	.circle .mark {
		width: 45cqmin;
	}
	.identity {
		padding: max(15px, 12cqmin);
	}
	.identity .mark {
		width: clamp(36px, 35cqmin, 70px);
	}
	[data-social-look='profile'] .mark {
		background: var(--social-brand);
		color: var(--social-icon);
		border-radius: 30%;
		padding: clamp(5px, 8cqmin, 16px);
	}
	.caption {
		min-width: 0;
		text-align: start;
	}
	.caption > * {
		display: block;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.caption span {
		font-size: 0.85em;
		margin-top: 3px;
	}
	.arrow {
		width: clamp(15px, 12cqmin, 21px);
		flex: none;
		margin-inline-start: auto;
	}
	@container (aspect-ratio < 1.65) {
		.identity {
			align-items: flex-start;
			justify-content: space-between;
			flex-direction: column;
			padding: 11cqmin;
			gap: 3cqmin;
		}
		.caption {
			max-width: 100%;
		}
		.arrow {
			position: absolute;
			top: 12cqmin;
			inset-inline-end: 12cqmin;
		}
		.caption strong {
			font-size: 0.91em;
		}
		.caption span {
			font-size: 0.8em;
		}
	}
	@container (width < 146px) or ((height < 120px) and (aspect-ratio < 1.65)) {
		.caption,
		.arrow {
			display: none;
		}
		.identity {
			align-items: center;
			justify-content: center;
		}
		.identity .mark {
			width: 48cqmin;
		}
	}
	@container (width < 200px) and (aspect-ratio >= 1.65) {
		.arrow {
			display: none;
		}
	}
	a {
		position: absolute;
		inset: 0;
		z-index: 5;
		border-radius: inherit;
	}
	a:focus-visible {
		outline: 3px solid currentColor;
		outline-offset: -6px;
		box-shadow:
			inset 0 0 0 4px white,
			inset 0 0 0 7px black;
	}
	@media (prefers-reduced-motion: no-preference) and (hover: hover) {
		.mark,
		.arrow {
			transition: transform 0.18s ease;
		}
		.destination:has(a:hover) .mark {
			transform: scale(1.055);
		}
		.destination:has(a:hover) .arrow {
			transform: translate(2px, -2px);
		}
	}
</style>
