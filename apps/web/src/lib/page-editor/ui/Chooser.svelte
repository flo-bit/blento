<script lang="ts">
	// What the three add buttons open. Elements: search with other names, paste a link to get the
	// element it is, or browse every group in one list. Sections: the section types, or the switch
	// that allows several. Page: a title.
	import { Button, Checkbox, Icon, Input, Label } from '@atmo-dev/kit';
	import { CornerDownLeft, type IconNode } from '@sketchyicons/svelte';
	import { sections, sectionKinds } from '../../page/sections.ts';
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
	const sectionTypes = sectionKinds.flatMap((id) =>
		sections[id].create.map((choice) =>
			'preset' in choice
				? {
						id,
						name: sections[id].name,
						icon: sections[id].icon,
						group: 'Layout',
						run: () => ed.addSection(choice.preset, id)
					}
				: {
						id: choice.source,
						name: choice.name,
						icon: choice.icon,
						group: 'Lists',
						run: () => ed.addList(choice.source)
					}
		)
	);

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
	let category = $state('');
	const jump = (name: string) => {
		category = category === name ? '' : name;
		list?.scrollTo({ top: 0 });
	};
	let resultsList = $state<HTMLElement>();
	$effect(() => {
		resultsList?.children[active]?.scrollIntoView({ block: 'nearest' });
	});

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
	const tile = `group/tile flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-xl px-1 pt-2 pb-2.5 text-center text-xs leading-tight text-base-700 outline-accent-700 hover:text-base-950 focus-visible:outline-2 dark:text-base-300 dark:outline-accent-300 dark:hover:text-base-50 ${hover}`;
	const line = `flex min-h-10 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-ui px-2.5 text-left text-[.8125rem] outline-accent-700 focus-visible:outline-2 dark:outline-accent-300 ${hover}`;
	const heading = 'px-1 pt-3 pb-1 text-xs font-medium text-base-600 dark:text-base-400';
</script>

{#snippet tiles(
	wide: boolean,
	entries: { key: string; name: string; icon: IconNode; run: () => void }[]
)}
	<div data-tiles class="grid grid-cols-3 gap-1">
		{#each entries as entry (entry.key)}
			<button type="button" data-tile class={tile} onclick={entry.run}>
				<span
					aria-hidden="true"
					class="bg-base-100 dark:bg-base-900/80 grid h-14 w-full place-items-center overflow-hidden rounded-xl transition-transform group-hover/tile:-translate-y-0.5 motion-reduce:transform-none"
				>
					{#if !wide && entry.name === 'Button'}<span
							class="bg-accent-500 text-base-950 rounded-full px-3 py-1.5 text-[.68rem] font-semibold"
						>
							Visit ↗
						</span>
					{:else if !wide && entry.name === 'Heading'}<span
							class="text-xl font-bold tracking-tight"
						>
							Aa
						</span>
					{:else if !wide && entry.name === 'Text'}<span class="grid w-3/5 gap-1 opacity-65">
							<span class="h-1 rounded bg-current"></span><span class="h-1 rounded bg-current"
							></span><span class="h-1 w-2/3 rounded bg-current"></span>
						</span>
					{:else if !wide && entry.name === 'Image'}<svg
							viewBox="0 0 100 56"
							width="100%"
							height="56"
							preserveAspectRatio="xMidYMid slice"
							class="bg-accent-100 text-accent-500 dark:bg-accent-950"
						>
							<circle cx="72" cy="17" r="9" fill="white" /><path
								fill="currentColor"
								d="M0 42 Q19 12 49 35 T100 25 V56 H0Z"
							/><path fill="currentColor" opacity=".55" d="M0 56Q50 52 69 36T100 42V56Z" />
						</svg>
					{:else if !wide && entry.name === 'Countdown'}<span
							class="flex items-center gap-2 text-sm font-bold tabular-nums"
						>
							{#each ['12d', '08h', '30m'] as part (part)}<span>
									{part.slice(0, -1)}<small class="font-normal opacity-60">{part.slice(-1)}</small>
								</span>{/each}
						</span>
					{:else if !wide && entry.name === 'Social icon'}<span
							class="bg-accent-500 grid size-9 place-items-center rounded-full text-white"
						>
							<Icon img={entry.icon} size={18} />
						</span>
					{:else if !wide && entry.name === 'Clock'}<span class="font-mono text-lg font-bold">
							10:24
						</span>
					{:else}<Icon img={entry.icon} size={24} />{/if}
				</span><span class="line-clamp-2 max-w-full">{entry.name}</span>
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
				bind:this={resultsList}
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
						No matching cards in this section. Try a different name or paste a link.
					</li>
				{/each}
			</ul>
		{:else}
			<div class="-mx-1 flex [scrollbar-width:none] gap-0.5 overflow-x-auto px-1" data-no-swipe>
				{#each [{ name: 'All' }, ...groups] as group (group.name)}
					<Button
						variant="ghost"
						size="sm"
						aria-pressed={group.name === (category || 'All')}
						class="text-base-600 dark:text-base-400 aria-pressed:bg-base-200 dark:aria-pressed:bg-base-700 aria-pressed:text-base-950 h-8 shrink-0 rounded-full px-2.5 text-xs dark:aria-pressed:text-white"
						onclick={() => jump(group.name === 'All' ? '' : group.name)}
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
				{#each groups.filter((group) => !category || group.name === category) as group (group.name)}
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
				Simple mode uses one section per page. Switch to Advanced to mix layouts: cards, a list of
				links, text, or your latest posts.
			</p>
			<Label>
				<Checkbox
					data-autofocus
					onchange={(event) => ed.setSeveral(event.currentTarget.checked)}
				/>Advanced mode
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
