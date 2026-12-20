<script lang="ts">
	import type { Snippet } from 'svelte';
	import { STATUSES, type ProjectLayout, type ProjectView } from '#lib/page/projects.ts';
	import { safeHref, safeSrc } from '#lib/page/safe.ts';

	let {
		projects,
		layout,
		editing = false,
		selected = null,
		keep = [],
		controls,
		name,
		description,
		onimage,
		imageProps,
		ondetails
	}: {
		projects: ProjectView[];
		layout: ProjectLayout;
		editing?: boolean;
		/** The project the editor has selected: its empty fields show as places to fill in. */
		selected?: string | null;
		/** Projects whose empty description field is in use: it stays until committed. */
		keep?: string[];
		/** The editor's tools for one project (shown on hover, focus or selection). */
		controls?: Snippet<[ProjectView, number]>;
		/** In-place editors for the name and description, drawn with the published typography. */
		name?: Snippet<[ProjectView]>;
		description?: Snippet<[ProjectView]>;
		/** Replace an image: the icon or cover is the button. */
		onimage?: (p: ProjectView, kind: 'icon' | 'cover', event: MouseEvent | KeyboardEvent) => void;
		imageProps?: (p: ProjectView, kind: 'icon' | 'cover') => Record<symbol, unknown>;
		/** Edit status and links: the badge and the links are the buttons. */
		ondetails?: (p: ProjectView, event: MouseEvent | KeyboardEvent) => void;
	} = $props();
	/** Attributes that turn a published element into an editor button, only while editing. */
	function press(label: string, run?: (event: MouseEvent | KeyboardEvent) => void) {
		if (!run) return {};
		return {
			role: 'button',
			tabindex: 0,
			'aria-label': label,
			'data-press': '',
			onclick: (event: MouseEvent) => run(event),
			onkeydown: (event: KeyboardEvent) => {
				if (event.key !== 'Enter' && event.key !== ' ') return;
				event.preventDefault();
				run(event);
			}
		};
	}
	const initial = (name: string) => [...name.trim()][0]?.toUpperCase() ?? '';
</script>

{#snippet icon(p: ProjectView, size: string, pressable = true)}
	<span
		class={['icon', size]}
		{...pressable ? imageProps?.(p, 'icon') : {}}
		aria-hidden={onimage && pressable ? undefined : 'true'}
		{...pressable
			? press(
					`${p.icon ? 'Replace' : 'Add'} icon of ${p.name}`,
					onimage && ((e) => onimage(p, 'icon', e))
				)
			: {}}
	>
		{#if safeSrc(p.icon)}<img src={safeSrc(p.icon)} alt="" loading="lazy" />{:else}{initial(
				p.name
			)}{/if}
	</span>
{/snippet}

{#snippet title(p: ProjectView)}
	{@const href = editing ? undefined : safeHref(p.href)}
	{#if name}<span class="name">{@render name(p)}</span>
	{:else if href}<a {href} target="_blank" rel="noopener noreferrer" class="name">{p.name}</a>
	{:else}<span class="name">{p.name}</span>{/if}
{/snippet}

{#snippet about(p: ProjectView)}
	{#if description && (p.description || selected === p.id || keep.includes(p.id))}<p
			class="description"
		>
			{@render description(p)}
		</p>
	{:else if p.description}<p class="description">{p.description}</p>{/if}
{/snippet}

{#snippet links(p: ProjectView)}
	{#if p.links.length}
		<ul class="links">
			{#each p.links as link, i (i)}
				{@const href = editing ? undefined : safeHref(link.href)}
				<li>
					{#if href}<a {href} target="_blank" rel="noopener noreferrer">{link.label}</a>
					{:else}<span {...press(`Edit links of ${p.name}`, ondetails && ((e) => ondetails(p, e)))}>
							{link.label}
						</span>{/if}
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

{#snippet status(p: ProjectView)}
	{#if p.status}<span
			class="status"
			{...press(`Status of ${p.name}: ${p.status}`, ondetails && ((e) => ondetails(p, e)))}
		>
			{STATUSES[p.status]}
		</span>{/if}
{/snippet}

<div class="projects" data-layout={layout} data-projects>
	{#each projects as p, i (p.id)}
		<article
			class="project"
			data-project={p.id}
			data-selected={editing && selected === p.id ? '' : undefined}
		>
			{#if layout === 'directory'}
				{@render icon(p, 'small')}
				<div class="body">
					<div class="head">{@render title(p)}{@render status(p)}</div>
					{@render about(p)}
					{@render links(p)}
				</div>
			{:else}
				{#if safeSrc(p.cover)}
					<div
						class="cover"
						{...imageProps?.(p, 'cover')}
						{...press(`Replace cover of ${p.name}`, onimage && ((e) => onimage(p, 'cover', e)))}
					>
						<img src={safeSrc(p.cover)} alt="" loading="lazy" />
					</div>
				{:else if layout === 'showcase'}
					<div
						class="cover empty"
						{...press(`Add cover to ${p.name}`, onimage && ((e) => onimage(p, 'cover', e)))}
					>
						{@render icon(p, 'large', false)}
					</div>
				{/if}
				<div class="body">
					<div class="head">
						{#if layout === 'grid' || safeSrc(p.cover)}{@render icon(p, 'small')}{/if}
						{@render title(p)}
						{@render status(p)}
					</div>
					{@render about(p)}
					{@render links(p)}
				</div>
			{/if}
			{@render controls?.(p, i)}
		</article>
	{/each}
</div>

<style>
	.projects {
		container-type: inline-size;
		display: grid;
		gap: 1rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.project {
		position: relative;
		display: grid;
		align-content: start;
		min-width: 0;
		overflow: hidden;
		border-radius: var(--theme-card-radius, 1rem);
		background: var(--theme-card-bg, color-mix(in srgb, currentColor 5%, transparent));
		color: var(--theme-card-text, inherit);
		border: var(--theme-card-border-width, 1px) solid
			var(--theme-card-border, color-mix(in srgb, currentColor 12%, transparent));
		box-shadow: var(--theme-card-shadow, none);
	}
	.body {
		display: grid;
		gap: 0.4rem;
		min-width: 0;
		padding: 0.9rem 1rem 1rem;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.6rem;
		min-width: 0;
	}
	.name {
		font-family: var(--theme-font-heading, inherit);
		font-weight: 650;
		font-size: 1.05rem;
		line-height: 1.25;
		color: var(--theme-card-heading, inherit);
		min-width: 0;
	}
	a.name,
	.links a {
		text-decoration: none;
	}
	a.name:hover,
	.links a:hover {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	[data-press] {
		cursor: pointer;
	}
	[data-press]:focus-visible,
	a:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 2px;
		border-radius: 0.25rem;
	}
	.description {
		margin: 0;
		font-size: 0.925rem;
		line-height: 1.45;
		color: var(--theme-card-body, inherit);
		opacity: 0.85;
		white-space: pre-line;
	}
	.status {
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1;
		padding: 0.3rem 0.5rem;
		border-radius: 999px;
		color: var(--theme-label-text, inherit);
		background: var(--theme-label-bg, color-mix(in srgb, currentColor 10%, transparent));
		white-space: nowrap;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.9rem;
		margin: 0.15rem 0 0;
		padding: 0;
		list-style: none;
		font-size: 0.875rem;
		font-weight: 550;
	}
	.links a,
	.links span {
		display: inline-block;
		min-height: 1.5rem;
		line-height: 1.5rem;
		color: var(--theme-card-link, inherit);
	}
	.icon {
		display: grid;
		place-items: center;
		flex: none;
		overflow: hidden;
		border-radius: 22%;
		font-weight: 700;
		color: var(--theme-card-accent-text, currentColor);
		background: var(--theme-card-accent-bg, color-mix(in srgb, currentColor 12%, transparent));
	}
	.icon img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.icon.small {
		width: 2rem;
		height: 2rem;
		font-size: 0.95rem;
	}
	.icon.large {
		width: 4.5rem;
		height: 4.5rem;
		font-size: 2rem;
	}
	.cover {
		aspect-ratio: 16 / 9;
		overflow: hidden;
		background: color-mix(in srgb, currentColor 6%, transparent);
	}
	.cover.empty {
		display: grid;
		place-items: center;
	}
	.cover img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	/* Grid: cards in as many columns as fit. */
	[data-layout='grid'] {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
	}

	/* Directory: one compact row per project. */
	[data-layout='directory'] {
		gap: 0;
	}
	[data-layout='directory'] .project {
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: start;
		gap: 0.85rem;
		padding: 0.85rem 0.25rem;
		border: 0;
		border-radius: 0;
		background: none;
		box-shadow: none;
		color: inherit;
		overflow: visible;
	}
	[data-layout='directory'] .project + .project {
		border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
	}
	[data-layout='directory'] .body {
		padding: 0;
		gap: 0.25rem;
	}
	[data-layout='directory'] .icon.small {
		width: 2.5rem;
		height: 2.5rem;
		margin-top: 0.1rem;
	}
	[data-layout='directory'] .name,
	[data-layout='directory'] .description,
	[data-layout='directory'] .links a {
		color: inherit;
	}

	/* Showcase: large covers, alternating sides on wide screens. */
	[data-layout='showcase'] {
		gap: 1.5rem;
	}
	[data-layout='showcase'] .name {
		font-size: 1.35rem;
	}
	@container (min-width: 44rem) {
		[data-layout='showcase'] .project {
			grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
			align-items: center;
		}
		[data-layout='showcase'] .project:nth-child(even) .cover {
			order: 2;
		}
		[data-layout='showcase'] .cover {
			height: 100%;
			min-height: 15rem;
			aspect-ratio: auto;
		}
		[data-layout='showcase'] .body {
			padding: 1.5rem;
			gap: 0.6rem;
		}
		[data-layout='showcase'] .description {
			font-size: 1rem;
		}
	}
</style>
