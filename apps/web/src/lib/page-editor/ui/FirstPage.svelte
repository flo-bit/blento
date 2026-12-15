<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { Button, Checkbox, Icon, Label } from '@atmo-dev/kit';
	import {
		ArrowRight,
		Check,
		Files,
		LayoutGrid,
		Link,
		Newspaper,
		Rows,
		Redo2,
		Sparkles
	} from '@sketchyicons/svelte';
	import { FIRST_KINDS } from '@atmo-dev/kit/page-editor/core';
	import { isRecipe, recipes, type RecipeId, type Starter } from '../recipes.ts';
	import { blockEditor } from '#lib/page-blocks/editor.ts';
	import { blocks } from '#lib/page/blocks.ts';
	import SectionSample from './SectionSample.svelte';
	import type { Trial } from '../guest.ts';
	import { profileLinks } from '../starter.ts';

	let {
		onpick,
		account,
		onredo,
		name,
		avatar,
		description,
		handle,
		trial,
		onimport,
		guest
	}: {
		onpick: (kind: Starter, color: string, links: string[]) => void;
		account?: Snippet;
		onredo?: () => void;
		name?: string;
		avatar?: string;
		description?: string;
		handle?: string;
		trial?: Trial;
		onimport: () => void;
		guest: boolean;
	} = $props();
	const layouts = {
		bento: [LayoutGrid, 'Arrange cards on a grid.'],
		links: [Link, 'Stack your links in a column.'],
		sections: [Rows, 'Mix layouts on one page.'],
		posts: [Newspaper, 'Put your writing first.'],
		multipage: [Files, 'Start with Home and About.']
	} as const;
	const colors = {
		pink: '#ec4899',
		orange: '#f97316',
		violet: '#8b5cf6',
		blue: '#3b82f6',
		zinc: '#71717a'
	};
	let ready = $state(false);
	let selected = $state<Starter>('bento');
	const designed = (Object.keys(recipes) as RecipeId[])
		.filter((key) => recipes[key].parts.every((part) => blockEditor(part.kind)))
		.map((id) => ({ id, label: recipes[id].label }));
	const entries = $derived(isRecipe(selected) ? designed : FIRST_KINDS);
	let color = $state<keyof typeof colors>('pink');
	let links = $derived(
		guest || selected === 'posts' || isRecipe(selected) ? [] : profileLinks(handle, description)
	);
	let include = $state(false);
	let fresh = $state(false);
	onMount(() => {
		ready = true;
	});
</script>

<div
	data-atmo-first-page
	data-ready={ready || undefined}
	class="bg-base-50 dark:bg-base-950 fixed inset-0 z-50 flex overflow-y-auto p-5 sm:p-9"
>
	<div class="m-auto w-full max-w-[54rem] max-md:flex max-md:max-h-full max-md:flex-col">
		{#if account}<div class="mb-2 flex shrink-0 justify-end">{@render account()}</div>{/if}
		{#if trial && !fresh}
			<div class="mx-auto grid max-w-sm gap-4 text-center">
				<h1 class="font-hand text-3xl font-bold">Pick up where you left off?</h1>
				<p class="text-base-600 dark:text-base-400 text-sm">
					This browser has a draft with {trial.doc.pages.length === 1
						? 'one page'
						: `${trial.doc.pages.length} pages`}. Review it as {handle} before publishing.
				</p>
				<Button onclick={onimport}>Use this draft</Button><Button
					variant="ghost"
					onclick={() => (fresh = true)}
				>
					Start fresh instead
				</Button>
			</div>
		{:else}
			<div class="max-md:-mx-5 max-md:overflow-y-auto max-md:px-5 max-md:pb-1">
				{#if onredo}
					<Button variant="secondary" size="sm" class="mb-3" onclick={onredo}>
						<Icon img={Redo2} size={16} /> Redo
					</Button>
				{/if}
				<h1 class="font-hand text-2xl font-bold tracking-tight min-[370px]:text-3xl sm:text-4xl">
					Let’s make your page.
				</h1>
				<p class="text-base-600 dark:text-base-400 mt-1 text-sm sm:text-base">
					<span class="max-md:hidden">Choose a starting point.</span>
					{guest ? 'Your draft stays in this browser.' : 'Nothing goes live until you publish.'}
				</p>
				<div
					class="mt-3 grid items-stretch gap-3 md:mt-8 md:grid-cols-[minmax(17rem,0.86fr)_1.2fr] md:gap-9"
				>
					<div class="grid content-center gap-1.5 max-md:order-2 max-md:grid-cols-2">
						{#if designed.length}
							<div
								class="bg-base-200/70 dark:bg-base-800 col-span-full mb-1 grid grid-cols-2 gap-1 rounded-xl p-1 text-[.8125rem]"
								role="group"
								aria-label="Starting points"
							>
								{#each ['Basics', 'Templates'] as name, i (name)}
									<button
										type="button"
										class="dark:aria-pressed:bg-base-700 min-h-9 cursor-pointer rounded-lg font-medium aria-pressed:bg-white aria-pressed:shadow-sm"
										aria-pressed={isRecipe(selected) === (i === 1)}
										onclick={() => {
											if (isRecipe(selected) !== (i === 1)) selected = i ? designed[0].id : 'bento';
										}}
									>
										{name}
									</button>
								{/each}
							</div>
						{/if}
						{#each entries as kind (kind.id)}
							{@const [icon, hint] = isRecipe(kind.id)
								? ([blocks[recipes[kind.id].parts[0].kind].icon, recipes[kind.id].hint] as const)
								: layouts[kind.id]}
							<button
								type="button"
								aria-pressed={selected === kind.id}
								onclick={() => (selected = kind.id)}
								ondblclick={() => onpick(kind.id, color, include ? links : [])}
								class="hover:bg-base-100 dark:hover:bg-base-900 aria-pressed:bg-accent-50 aria-pressed:border-accent-400 dark:aria-pressed:bg-accent-950/40 focus-visible:outline-accent-500 flex cursor-pointer items-center gap-3 rounded-2xl border border-transparent px-3 py-2 text-left transition-colors max-md:min-h-11 max-md:gap-1.5 max-md:rounded-xl max-md:px-2 md:py-3 max-md:[&>svg]:size-4"
							>
								<Icon img={icon} size={22} class="text-accent-600 dark:text-accent-400 shrink-0" />
								<span class="flex-1">
									<span class="block text-sm font-semibold max-sm:text-[.8125rem]">
										{kind.label}
									</span><span
										class="text-base-600 dark:text-base-400 block text-[.8125rem] max-md:sr-only"
									>
										{hint}
									</span>
								</span>
								{#if kind.id === selected}<Icon img={Check} size={18} class="max-md:hidden" />{/if}
							</button>
						{/each}
						<p
							class="text-base-600 dark:text-base-400 col-span-full mt-1 text-center text-[.8125rem] md:hidden"
							aria-live="polite"
						>
							{isRecipe(selected) ? recipes[selected].hint : layouts[selected][1]}
						</p>
					</div>
					<div class="sample" style:--paint={colors[color]}>
						{#key selected}
							<div class="paper" aria-hidden="true">
								{#if selected === 'multipage'}<div
										class="mb-3 flex justify-center gap-4 text-[.72rem]"
									>
										<strong>Home</strong> About
									</div>{/if}
								{#if !isRecipe(selected) || recipes[selected].profile}
									<div class="flex items-center gap-3">
										{#if avatar}<img
												src={avatar}
												alt=""
												class="size-11 rounded-full object-cover"
											/>{:else}<span class="portrait"><Icon img={Sparkles} size={23} /></span>{/if}
										<div class="min-w-0">
											<div class="truncate font-bold">{name || 'Your name'}</div>
											<div class="truncate text-xs opacity-70">
												{description || 'A little about you'}
											</div>
										</div>
									</div>
								{/if}
								{#if isRecipe(selected)}
									<div
										class="grid justify-items-center gap-1"
										style="--color-accent-500:var(--paint)"
									>
										{#each recipes[selected].parts as part (part.kind)}
											<div class={recipes[selected].parts.length > 1 ? 'w-3/5' : 'w-full'}>
												<SectionSample kind={part.kind} />
											</div>
										{/each}
									</div>
								{:else if selected === 'links'}
									{#each ['My portfolio', 'Bluesky', 'Get in touch'] as title (title)}<div
											class="sample-link"
										>
											{title}<span>↗</span>
										</div>{/each}
								{:else if selected === 'posts'}
									{#each ['A new beginning', 'Notes from the studio'] as title (title)}<article
											class="mt-3 border-t border-current/10 pt-2"
										>
											<strong class="text-sm">{title}</strong>
											<div class="line"></div>
											<div class="line w-2/3"></div>
										</article>{/each}
								{:else}
									{#if selected === 'sections'}<div class="mt-3 text-xs font-semibold">
											Latest work
										</div>{/if}
									<div class="tiles">
										<div class="landscape">
											<svg
												viewBox="0 0 160 95"
												preserveAspectRatio="xMidYMid slice"
												width="100%"
												height="100%"
											>
												<circle cx="112" cy="30" r="16" fill="white" /><path
													d="M0 68Q30 19 89 62T160 46V95H0Z"
													fill="var(--paint)"
												/><path d="M0 92Q35 99 90 65T160 75V95H0Z" fill="currentColor" />
											</svg>
										</div>
										<div class="sample-tile font-hand">Hello!</div>
										{#if selected === 'bento'}<div class="sample-tile">♫</div>
											<div class="sample-tile text-xs">My work ↗</div>{/if}
									</div>
									{#if selected === 'sections'}<div class="sample-link">
											Contact <span>↗</span>
										</div>{/if}
								{/if}
							</div>
						{/key}
						<div role="group" aria-label="Accent color" class="flex gap-2">
							{#each Object.entries(colors) as [key, value] (key)}<button
									type="button"
									class="swatch"
									aria-label={key}
									aria-pressed={color === key}
									style:background={value}
									onclick={() => (color = key as keyof typeof colors)}
								>
									{#if color === key}<Icon img={Check} size={16} />{/if}
								</button>{/each}
						</div>
					</div>
				</div>
			</div>
			<div
				class="mt-5 flex shrink-0 flex-wrap items-center justify-between gap-4 max-md:mt-2 max-md:gap-2"
			>
				<div class="min-w-0 text-[.8125rem]">
					{#if links.length}
						<Label>
							<Checkbox
								checked={include}
								onchange={(e) => (include = e.currentTarget.checked)}
							/>Add {links.length === 1
								? 'my profile link'
								: `${links.length} links from my profile`}
						</Label>
						<p class="text-base-500 mt-1 max-w-xs break-words">
							{links.map((url) => new URL(url).hostname).join(' · ')}
						</p>
					{:else}<p class="text-base-500">Example content won’t be added.</p>{/if}
				</div>
				<Button
					size="lg"
					class="max-md:w-full"
					onclick={() => onpick(selected, color, include ? links : [])}
				>
					Start editing <Icon img={ArrowRight} size={18} />
				</Button>
			</div>
		{/if}
	</div>
</div>

<style>
	.sample {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1.3rem;
		background: color-mix(in srgb, var(--paint) 11%, transparent);
		border-radius: 1.5rem;
		padding: 1.5rem;
		overflow: hidden;
	}
	.paper {
		width: min(19rem, 100%);
		padding: 1.35rem;
		border-radius: 1.25rem;
		background: var(--color-base-50, #fafafa);
		color: #27272a;
		box-shadow:
			0 12px 30px -14px #0005,
			0 1px 3px #0001;
		transform: rotate(-2deg);
	}
	.sample-link,
	.sample-tile,
	.portrait {
		display: flex;
		align-items: center;
		justify-content: center;
		background: color-mix(in srgb, var(--paint) 16%, white);
		border-radius: 0.7rem;
		font-weight: 600;
	}
	.portrait {
		width: 2.75rem;
		height: 2.75rem;
		flex-shrink: 0;
		border-radius: 100%;
	}
	.sample-link {
		margin-top: 0.55rem;
		font-size: 0.75rem;
		padding: 0.6rem 1rem;
		justify-content: space-between;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		grid-auto-rows: 4.6rem;
		gap: 0.45rem;
		margin-top: 0.85rem;
	}
	.landscape,
	.sample-tile:last-child:not(:nth-child(2)) {
		grid-column: span 2;
	}
	.landscape {
		border-radius: 0.7rem;
		background: color-mix(in srgb, var(--paint) 24%, white);
		overflow: hidden;
	}
	.line {
		height: 0.3rem;
		border-radius: 1rem;
		background: #27272a19;
		margin-top: 0.4rem;
	}
	.swatch {
		cursor: pointer;
		display: grid;
		place-items: center;
		width: 1.85rem;
		height: 1.85rem;
		color: white;
		border-radius: 100%;
		transition: transform 0.15s;
	}
	.swatch[aria-pressed='true'] {
		outline: 1.5px solid var(--paint);
		outline-offset: 3px;
	}
	.swatch:hover {
		transform: translateY(-2px);
	}
	@media (prefers-reduced-motion: no-preference) {
		.paper {
			animation: settle 0.23s ease-out;
		}
		@keyframes settle {
			from {
				transform: translateY(5px) rotate(0);
				opacity: 0.5;
			}
		}
	}
	@media (max-width: 47.99rem) {
		.sample {
			height: 13rem;
			gap: 0.65rem;
			padding: 0.65rem;
		}
		.paper {
			zoom: 0.58;
		}
		.swatch {
			width: 1.55rem;
			height: 1.55rem;
		}
	}
	@media (max-width: 47.99rem) and (max-height: 38rem) {
		.sample {
			height: 8.5rem;
			gap: 0.4rem;
		}
		.paper {
			zoom: 0.34;
		}
	}
</style>
