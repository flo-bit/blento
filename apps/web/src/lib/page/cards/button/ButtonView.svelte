<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeHref } from '../../safe.ts';
	import ButtonLabel from './ButtonLabel.svelte';
	import SiteButton from './SiteButton.svelte';
	import { buttonLook } from './looks.ts';

	let { data, rowId }: Pick<CardViewProps<CardData>, 'data'> & { rowId?: string } = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const look = $derived(buttonLook(settings.look));
	const external = $derived(/^https?:/i.test(safeHref(settings.href) ?? ''));
	const classes = $derived([
		'block w-full cursor-pointer rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2',
		!rowId && 'h-full',
		data?.color !== 'transparent' && 'hover:bg-accent-100/20'
	]);
</script>

{#snippet content()}
	<ButtonLabel {settings} row={!!rowId} transparent={data?.color === 'transparent'}>
		{settings.text || (rowId ? 'Link' : 'Click me')}
	</ButtonLabel>
{/snippet}

{#if look}
	<SiteButton
		{look}
		{settings}
		{rowId}
		row={!!rowId}
		login={settings.href === '#login' ? () => host.login?.() : undefined}
	/>
{:else if settings.href === '#login'}
	<button type="button" id={rowId} onclick={() => host.login?.()} class={classes}>
		{@render content()}
	</button>
{:else}
	<a
		id={rowId}
		href={safeHref(settings.href || '#')}
		target={external ? '_blank' : undefined}
		rel={external ? 'noopener noreferrer' : undefined}
		class={classes}
	>
		{@render content()}
	</a>
{/if}
