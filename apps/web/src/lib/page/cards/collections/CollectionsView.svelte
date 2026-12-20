<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { Icon, Modal } from '@atmo-dev/kit';
	import { AtmosphereLogo } from '@atmo-dev/kit/logos';
	import { ArrowUpRight } from '@sketchyicons/svelte';
	import { siBluesky } from 'simple-icons';
	import { getPageHost, type CardData } from '../../context.ts';
	import { lookOf } from '../../look.ts';
	import { safeHref } from '../../safe.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import { atmosphere } from './atmosphere.ts';
	import { preview } from './preview.ts';
	import AppExample from '../apps/AppExample.svelte';

	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const guest = did === 'did:example:atmo-guest';
	const settings = $derived(data?.settings ?? {});
	const look = $derived(lookOf(settings, 'atprotocollections'));
	const live = useLive(
		host,
		(sources) => loads.atprotocollections(nodeFor('atprotocollections', settings, did), sources),
		() => guest || !!data?.loaded
	);
	const collections = $derived((data?.loaded ?? live.value) as string[] | undefined);
	const groups = $derived(collections?.map((domain) => atmosphere(domain, did)));
	let bounds = $state<DOMRectReadOnly>();
	let open = $state(false);
	let trigger = $state<HTMLButtonElement>();
	const fit = $derived(preview(look, bounds?.width ?? 0, bounds?.height ?? 0, groups?.length ?? 0));
</script>

{#snippet entry(group: ReturnType<typeof atmosphere>)}
	<a
		class="group-link"
		target="_blank"
		rel="noopener noreferrer"
		href={safeHref(group.href)}
		aria-label={group.profile ? `${group.name} profile` : `${group.name} records`}
		title={group.profile ? `${group.name} profile` : `${group.domain} records`}
	>
		{@render mark(group)}
		<span class="label">
			<span class="block truncate">{group.name}</span>
			<span class="hint">
				{group.profile ? 'Profile' : group.name === group.domain ? 'Records' : group.domain}
			</span>
		</span>
		<span class="arrow"><Icon img={ArrowUpRight} size={15} /></span>
	</a>
{/snippet}

{#snippet mark(group: ReturnType<typeof atmosphere>)}
	<span class="mark" class:brand={!!group.logo} aria-hidden="true">
		{#if group.logo}
			<AtmosphereLogo
				logo={group.logo}
				alt=""
				size={group.logo.id === 'plyr' ? 28 : group.logo.id === 'grain' ? 21 : 24}
			/>
		{:else if group.domain === 'bsky.app'}
			<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor">
				<path d={siBluesky.path} />
			</svg>
		{:else}
			<Icon img={group.icon} size={21} />
		{/if}
	</span>
{/snippet}

{#if editing && !groups?.length && (guest || collections)}
	<AppExample hint={guest ? 'Sign in to show your apps' : 'No public collections'}>
		<div class="absolute inset-0 flex flex-wrap items-center justify-center gap-2 overflow-hidden">
			{#each ['bsky.app', 'atmo.page', 'tangled.org'] as domain (domain)}
				{#if look === 'technical'}<span class="domain">{domain}</span>{:else}
					{@render mark(atmosphere(domain, did))}
				{/if}
			{/each}
		</div>
	</AppExample>
{:else}
	<div class="atmosphere" inert={editing && !!groups?.length}>
		<div class="inside">
			<div class="heading">{look === 'technical' ? 'My collections' : 'My Atmosphere'}</div>
			{#if groups?.length}
				{#if look === 'technical'}
					<div class="domains">
						{#each groups as group (group.domain)}
							<a
								class="domain"
								target="_blank"
								rel="noopener noreferrer"
								href={safeHref(group.records)}
							>
								{group.domain}
							</a>
						{/each}
					</div>
				{:else}
					<div
						class="groups"
						class:list={fit.list}
						class:tight={fit.tight}
						class:compact={fit.compact}
						class:measured={bounds?.width && bounds?.height}
						bind:contentRect={bounds}
					>
						{#each groups.slice(0, fit.visible) as group (group.domain)}
							{@render entry(group)}
						{/each}
						{#if fit.more}
							<button
								class="group-link"
								bind:this={trigger}
								type="button"
								aria-haspopup="dialog"
								aria-label={`Show all collections, ${fit.more} more`}
								onclick={() => (open = true)}
							>
								<span class="mark">+{fit.more}</span><span class="label">More</span>
							</button>
						{/if}
					</div>
				{/if}
			{:else}
				<p class="text-sm opacity-75" role="status">
					{groups
						? 'No public collections'
						: live.pending
							? 'Loading collections…'
							: 'Collections unavailable'}
				</p>
			{/if}
		</div>
	</div>
{/if}
{#if !editing && groups?.length && open}
	<Modal
		bind:open
		title="My Atmosphere"
		class="max-w-sm"
		onCloseAutoFocus={(event) => {
			if (trigger) {
				event.preventDefault();
				trigger.focus();
			}
		}}
	>
		<div class="list full">
			{#each groups as group (group.domain)}{@render entry(group)}{/each}
		</div>
	</Modal>
{/if}

<style>
	.atmosphere {
		container-type: size;
		height: 100%;
	}
	.inside {
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: clamp(10px, 6cqmin, 22px);
		gap: clamp(8px, 5cqmin, 16px);
	}
	.heading {
		font-size: clamp(15px, 9cqmin, 22px);
		line-height: 1.2;
		letter-spacing: -0.025em;
		font-weight: 650;
	}
	.groups {
		flex: 1;
		min-height: 0;
		display: grid;
		overflow: auto;
		grid-template-columns: repeat(auto-fit, minmax(min(64px, 100%), 1fr));
		gap: 6px 4px;
		align-items: center;
	}
	.groups.tight {
		grid-template-columns: repeat(auto-fit, minmax(min(56px, 100%), 1fr));
	}
	.tight .mark {
		width: 30px;
		border-radius: 9px;
	}
	.groups.measured {
		overflow: clip;
		grid-auto-rows: 1fr;
	}
	.group-link {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		min-width: 0;
		border-radius: 10px;
	}
	.measured:not(.list) .group-link {
		container-type: size;
		align-self: stretch;
		justify-content: center;
	}
	@container (height >= 84px) and (width >= 64px) {
		.measured:not(.list) .mark {
			width: 52px;
			border-radius: 16px;
			margin-bottom: 5px;
		}
		.measured:not(.list) .mark :global(img),
		.measured:not(.list) .mark :global(svg) {
			transform: scale(1.4);
		}
		.measured:not(.list) .label {
			font-size: 13px;
		}
	}
	.group-link:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: -2px;
	}
	button {
		cursor: pointer;
		font-size: 14px;
		font-weight: 600;
	}
	.mark,
	.domain {
		background: color-mix(in srgb, currentColor 8%, transparent);
		border-radius: 12px;
	}
	.mark {
		width: 36px;
		aspect-ratio: 1;
		display: grid;
		place-items: center;
		flex: none;
	}
	.brand {
		background: white;
		box-shadow: inset 0 0 0 1px rgb(0 0 0 / 8%);
	}
	.label {
		min-width: 0;
		max-width: 100%;
		font-size: 12px;
		font-weight: 500;
		line-height: 16px;
	}
	.hint,
	.arrow {
		display: none;
		font-size: 11px;
		opacity: 0.72;
		font-weight: 400;
	}
	.group-link:hover .mark,
	.domain:hover {
		box-shadow: inset 0 0 0 2px color-mix(in srgb, currentColor 24%, transparent);
	}
	.domains {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		overflow: auto;
	}
	.domain {
		font-size: 12px;
		overflow-wrap: anywhere;
		padding: 8px 10px;
	}
	.groups.list {
		grid-template-columns: repeat(auto-fit, minmax(min(144px, 100%), 1fr));
	}
	.list .group-link {
		flex-direction: row;
		gap: 8px;
	}
	.list .label {
		font-size: 14px;
		flex: 1;
		text-align: left;
	}
	.list :is(.hint, .arrow) {
		display: block;
	}
	.groups .hint {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.full {
		display: grid;
		gap: 6px;
		grid-template-columns: minmax(0, 1fr);
		overflow-wrap: anywhere;
	}
	.full .group-link {
		min-height: 44px;
	}
	.full .label :global(.truncate) {
		white-space: normal;
	}
	.compact:not(.list) .label {
		display: none;
	}
	@container (height < 110px) {
		.heading {
			display: none;
		}
	}
</style>
