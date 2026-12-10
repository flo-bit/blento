<script lang="ts">
	// What the three add buttons open. Elements: search with other names, paste a link to get the
	// element it is, or browse every group in one list. Sections: the section types, or the switch
	// that allows several. Page: a title.
	import { Button, Checkbox, Icon, Input, Label } from '@atmo-dev/kit';
	import {
		CornerDownLeft,
		LayoutGrid,
		List,
		Newspaper,
		Rss,
		CalendarDays,
		Type,
		type IconNode
	} from '@sketchyicons/svelte';
	import type { Source } from '@atmo-dev/kit/page-editor/core';
	import type { AddKind, EditorState } from '../editor.svelte.ts';
	import { GROUPS, matches, type Element } from '../registry.ts';

	let {
		ed,
		kind,
		onpick,
		ondone
	}: {
		ed: EditorState;
		kind: AddKind;
		/** An element was picked; the editor adds it (some need a dialog first). */
		onpick: (element: Element, settings?: Record<string, unknown>) => void;
		/** A section or page was added; the chooser closes. */
		ondone: () => void;
	} = $props();

	let query = $state('');
	let active = $state(0);
	let title = $state('');
	let list = $state<HTMLElement>();
	let fitting = $derived(ed.fitting);
	let groups = $derived(
		GROUPS.map((name) => ({
			name,
			entries: fitting.filter((entry) => entry.group === name)
		})).filter((group) => group.entries.length)
	);
	const sectionTypes: {
		id: string;
		name: string;
		icon: IconNode;
		group: 'Layout' | 'Lists';
		run: () => void;
	}[] = [
		{
			id: 'grid',
			name: 'Cards',
			icon: LayoutGrid,
			group: 'Layout',
			run: () => void ed.addSection('grid')
		},
		{
			id: 'links',
			name: 'Links',
			icon: List,
			group: 'Layout',
			run: () => void ed.addSection('links')
		},
		{
			id: 'text',
			name: 'Text',
			icon: Type,
			group: 'Layout',
			run: () => void ed.addSection('text')
		},
		...(
			[
				['posts', 'Posts', Rss],
				['blog', 'Blog', Newspaper],
				['events', 'Events', CalendarDays]
			] as const
		).map(([id, name, icon]) => ({
			id,
			name,
			icon,
			group: 'Lists' as const,
			run: () => ed.addList(id as Source)
		}))
	];

	type Result = { key: string; name: string; icon: IconNode; hint: string; run: () => void };
	let text = $derived(query.trim());
	let link = $derived(/^https?:\/\/\S+$/i.test(text) ? ed.detect(text) : null);
	let results = $derived.by((): Result[] => {
		if (!text) return [];
		if (link) {
			const found = link;
			return [
				{
					key: 'link',
					name: `Add as ${found.element.name}`,
					icon: found.element.icon,
					hint: '',
					run: () => onpick(found.element, found.settings)
				}
			];
		}
		const words = text.toLowerCase().split(/\s+/);
		const rank = (name: string) => (name.toLowerCase().startsWith(words[0]) ? 0 : 1);
		return fitting
			.filter((entry) => matches(entry, words))
			.sort((a, b) => rank(a.name) - rank(b.name))
			.map((entry) => ({
				key: entry.type.type,
				name: entry.name,
				icon: entry.icon,
				hint: entry.group,
				run: () => onpick(entry)
			}));
	});
	$effect(() => {
		if (active >= results.length) active = 0;
	});
	const jump = (name: string) =>
		list
			?.querySelector(`[data-group="${name}"]`)
			?.scrollIntoView({ block: 'start', behavior: 'smooth' });

	/** Arrow keys move through the tiles as a grid; up from the first row goes back to search. */
	function tileKeys(event: KeyboardEvent) {
		const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[event.key];
		if (!step || !list) return;
		const tiles = [...list.querySelectorAll<HTMLElement>('[data-tile]')];
		const at = tiles.indexOf(event.target as HTMLElement);
		if (at < 0) return;
		event.preventDefault();
		const grid = (event.target as HTMLElement).closest<HTMLElement>('[data-tiles]');
		const columns = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 4;
		const next = at + (Math.abs(step) === 4 ? Math.sign(step) * columns : step);
		if (next < 0) return list.parentElement?.querySelector<HTMLElement>('input')?.focus();
		tiles[Math.min(next, tiles.length - 1)]?.focus();
	}

	const hover = 'hover:bg-base-100 dark:hover:bg-base-950';
	const tile = `flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-ui px-1 pt-3 pb-2.5 text-center text-xs leading-tight text-base-700 outline-accent-700 hover:text-base-950 focus-visible:outline-2 dark:text-base-300 dark:outline-accent-300 dark:hover:text-base-50 ${hover}`;
	const line = `flex min-h-10 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-ui px-2.5 text-left text-[.8125rem] outline-accent-700 focus-visible:outline-2 dark:outline-accent-300 ${hover}`;
	const heading = 'px-1 pt-3 pb-1 text-xs font-medium text-base-600 dark:text-base-400';
</script>

{#snippet tiles(
	wide: boolean,
	entries: { key: string; name: string; icon: IconNode; run: () => void }[]
)}
	<div data-tiles class={['grid gap-1', wide ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-4']}>
		{#each entries as entry (entry.key)}
			<button type="button" data-tile class={tile} onclick={entry.run}>
				<Icon img={entry.icon} size={22} /><span class="line-clamp-2 max-w-full">{entry.name}</span>
			</button>
		{/each}
	</div>
{/snippet}

{#if kind === 'elements'}
	<div class="flex min-h-0 flex-1 flex-col gap-2">
		<Input
			type="search"
			aria-label="Search, or paste a link"
			placeholder="Search, or paste a link"
			autocomplete="off"
			autocapitalize="off"
			data-autofocus
			bind:value={query}
			onkeydown={(event) => {
				if (event.key === 'Enter' && results[active]) {
					event.preventDefault();
					results[active].run();
				} else if (
					text &&
					results.length &&
					(event.key === 'ArrowDown' || event.key === 'ArrowUp')
				) {
					event.preventDefault();
					active =
						(active + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
				} else if (!text && event.key === 'ArrowDown') {
					event.preventDefault();
					list?.querySelector<HTMLElement>('[data-tile]')?.focus();
				}
			}}
		/>
		{#if text}
			<ul
				role="listbox"
				aria-label="Results"
				class="-mx-1 grid min-h-0 flex-1 content-start gap-0.5 overflow-y-auto overscroll-contain px-1 sm:max-h-80"
			>
				{#each results as result, index (result.key)}
					{@const on = index === active}
					<li role="option" aria-selected={on}>
						<button
							type="button"
							class={[line, on && 'bg-base-100 dark:bg-base-950']}
							onclick={result.run}
						>
							<Icon img={result.icon} size={17} class="shrink-0 opacity-70" />
							<span class="truncate">{result.name}</span>
							<span class="text-base-500 ml-auto shrink-0 text-xs">{result.hint}</span>
							{#if on}<Icon img={CornerDownLeft} size={14} class="shrink-0 opacity-50" />{/if}
						</button>
					</li>
				{:else}
					<li class="text-base-600 dark:text-base-400 px-2.5 py-3 text-[.8125rem]">
						Nothing called “{text}”.
					</li>
				{/each}
			</ul>
		{:else}
			<div class="-mx-1 flex [scrollbar-width:none] gap-0.5 overflow-x-auto px-1" data-no-swipe>
				{#each groups as group (group.name)}
					<Button
						variant="ghost"
						size="sm"
						class="text-base-600 dark:text-base-400 h-7 shrink-0 px-2 text-xs"
						onclick={() => jump(group.name)}
					>
						{group.name}
					</Button>
				{/each}
			</div>
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				bind:this={list}
				class="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-1 sm:max-h-[min(26rem,60dvh)]"
				onkeydown={tileKeys}
			>
				{#each groups as group (group.name)}
					<section data-group={group.name} aria-label={group.name}>
						<h3 class={heading}>{group.name}</h3>
						{@render tiles(
							false,
							group.entries.map((entry) => ({
								key: entry.type.type,
								name: entry.name,
								icon: entry.icon,
								run: () => onpick(entry)
							}))
						)}
					</section>
				{/each}
			</div>
		{/if}
	</div>
{:else if kind === 'sections'}
	<div class="grid gap-3">
		{#if ed.several}
			{#each ['Layout', 'Lists'] as name (name)}
				<section aria-label={name}>
					<h3 class={[heading, '!pt-0']}>{name}</h3>
					{@render tiles(
						true,
						sectionTypes
							.filter((type) => type.group === name)
							.map((type) => ({
								key: type.id,
								name: type.name,
								icon: type.icon,
								run: () => {
									type.run();
									ondone();
								}
							}))
					)}
				</section>
			{/each}
		{:else}
			<p class="text-base-600 dark:text-base-400 text-[.8125rem]">
				This page is one block of elements. With several sections, each part gets its own layout:
				cards, a list of links, text, or your latest posts.
			</p>
			<Label>
				<Checkbox
					data-autofocus
					onchange={(event) => ed.setSeveral(event.currentTarget.checked)}
				/>Several sections
			</Label>
		{/if}
	</div>
{:else}
	<form
		class="flex gap-2"
		onsubmit={(event) => {
			event.preventDefault();
			if (ed.addPage(title)) ondone();
		}}
	>
		<Input aria-label="Page title" placeholder="Page title" data-autofocus bind:value={title} />
		<Button type="submit" class="shrink-0">Add page</Button>
	</form>
{/if}
