<script lang="ts">
	import type { PickerItem } from '../picker-drag.ts';
	import { untrack } from 'svelte';
	import { Button, Icon, Input, Tabs } from '@atmo-dev/kit';
	import {
		FilePlus,
		Sticker,
		LayoutTemplate,
		CornerDownLeft,
		Image,
		TextInitial,
		X,
		type IconNode
	} from '@sketchyicons/svelte';
	import { layouts } from '../add-layouts.ts';
	import { maxPastedLinks } from '../paste-links.ts';
	import { contactAddress, countNames, typedLinks } from '../add-search.ts';
	import SectionSample from './SectionSample.svelte';
	import { splitSide } from '../../page/split.ts';
	import NewPage from './NewPage.svelte';
	import type { AddKind, EditorState } from '../editor.svelte.ts';
	import { bigSocialSettings, pasteAddresses, socialBatch } from '../social.ts';
	import { matches, socialIcons, type Element } from '../registry.ts';
	import { integrationTarget, changed } from '../placement.ts';
	import { kindOf } from '../document.ts';
	import {
		integrationEntries,
		connectGallery,
		isSourceElement,
		sourceForUrl,
		type IntegrationChoice
	} from '../integrations.ts';
	import Integration from './Integration.svelte';

	let {
		ed,
		kind,
		onchoose,
		onpick,
		onlayout,
		onlift,
		initialApp,
		ondone
	}: {
		ed: EditorState;
		kind: AddKind;
		onchoose: (kind: AddKind) => void;
		onpick: (element: Element, settings?: Record<string, unknown>) => void;
		onlayout: (layout: (typeof layouts)[number]) => void;
		onlift: (event: PointerEvent, name: string, item: PickerItem) => void;
		initialApp?: { id: string; initial?: string };
		ondone: () => void;
	} = $props();
	const resultsId = $props.id();
	let query = $state('');
	let active = $state(0);
	let tab = $state(untrack(() => (kind === 'sections' ? 'layouts' : 'content')));

	let field = $state<HTMLElement>();
	let resultsList = $state<HTMLElement>();
	let app = $state(untrack(() => initialApp));
	const target = $derived(ed.insertion);
	const locked = $derived(target?.entry === 'local');
	const standalone = $derived(ed.cardSlot?.card === 'new');
	const context = $derived(target?.anchor);
	const contextName = $derived.by(() => {
		if (!context) return '';
		const label = ed.sectionName(context);
		const peers = ed.content.filter((s) => ed.sectionName(s) === label);
		return peers.length > 1 ? `${label} ${peers.indexOf(context) + 1}` : label;
	});
	function clearContext() {
		ed.select(null);
		ed.currentId = null;
		ed.beginAdd();
		active = 0;
	}
	const gallery = $derived(
		target?.collection && kindOf(target.collection) === 'gallery' ? target.collection : undefined
	);
	const destination = $derived(integrationTarget(ed, target));
	function integrate(choice: IntegrationChoice) {
		if (!ed.validAdd) {
			ed.say(changed);
			return ondone();
		}
		if (
			gallery &&
			!gallery.children?.length &&
			(choice.kind === 'card'
				? choice.element.type.cardType === 'grain-gallery'
				: choice.feed.sources[0]?.mediaOnly)
		) {
			if (!connectGallery(ed, gallery, choice)) ed.say(changed);
		} else if (choice.kind === 'card') return onpick(choice.element, choice.settings);
		else if (
			standalone ||
			(target?.implicit && !['grid', 'links', 'canvas'].includes(kindOf(target.collection!)))
		) {
			if (!ed.addList(choice.feed)) ed.say(changed);
		} else {
			const result = ed.addFeedRow(choice.feed);
			if ('error' in result) ed.say(result.error);
		}
		ondone();
	}
	// Older integrations can hand off to the existing settings dialog.
	$effect(() => {
		if (app && ed.feedDraft) ondone();
	});
	type Result = {
		key: string;
		name: string;
		icon: IconNode;
		hint: string;
		keywords?: string;
		drag?: PickerItem;
		run: () => void;
	};
	const apps = $derived(
		integrationEntries(destination).map(({ id, name, icon, keywords }) => ({
			key: `app-${id}`,
			drag: { app: id },
			name,
			icon,
			keywords,
			hint: 'App',
			run: () => {
				app = { id };
			}
		}))
	);
	const layoutEntries = $derived(
		locked
			? []
			: layouts
					.filter(({ id }) => id !== 'projects' || ed.projects)
					.map((layout) => ({
						key: `layout-${layout.id}`,
						name: layout.name,
						keywords: layout.keywords,
						drag: { layout },
						icon: LayoutTemplate,
						hint: 'Layout',
						run: () => onlayout(layout)
					}))
	);
	const extras = $derived(
		target?.entry !== 'global'
			? []
			: [
					{
						key: 'page',
						name: 'New page',
						keywords: 'add page',
						icon: FilePlus,
						hint: 'Site',
						run: () => onchoose('page')
					},
					{
						key: 'sticker',
						name: 'Sticker',
						icon: Sticker,
						hint: 'Page',
						run: () => onchoose('sticker')
					}
				]
	);
	const originalSide = $derived.by((): Result[] => {
		const slot = ed.splitSlot;
		if (!slot?.original.children?.some((n) => splitSide(n.style) === slot.split)) return [];
		const copy = slot.split === 'copy';
		return [
			{
				key: 'split-default',
				name: copy ? 'Title & buttons' : 'Photo panel',
				icon: copy ? TextInitial : Image,
				hint: 'Split',
				run: () => {
					ed.resetSplitSide();
					ondone();
				}
			}
		];
	});
	const fitting = $derived(ed.fitting.filter((entry) => !isSourceElement(entry)));
	const item = (entry: Element): Result => ({
		key: entry.type.type,
		name: entry.name,
		icon: entry.icon,
		hint: 'Content',
		drag: { element: entry },
		run: () => onpick(entry)
	});
	const groups = $derived(
		[
			{
				name: 'Basics',
				entries: [...originalSide, ...fitting.filter((e) => e.group === 'Basics').map(item)]
			},
			{ name: 'Apps', entries: apps },
			...['Media', 'Social', 'Utilities', 'Visual', 'Content'].map((name) => ({
				name,
				entries: [
					...fitting.filter((e) => e.group === name).map(item),
					...(name === 'Visual' ? extras.filter((e) => e.key === 'sticker') : [])
				]
			}))
		].filter((group) => group.entries.length)
	);
	const text = $derived(query.trim());
	const typed = $derived(typedLinks(text));
	const links = $derived(typed?.links);
	const batchError = $derived(
		links && links.length > maxPastedLinks
			? `Paste up to ${maxPastedLinks} links at once.`
			: links && links.length > 1 && (ed.splitSlot || ed.cardSlot?.card === 'replace')
				? 'Paste one link at a time here.'
				: ''
	);
	function named(): Result[] {
		const words = text.toLowerCase().split(/\s+/);
		const found = [
			...fitting.filter((e) => matches(e, words)).map(item),
			...[...originalSide, ...apps, ...layoutEntries, ...extras].filter((e: Result) =>
				words.every((w) => `${e.name} ${e.keywords ?? ''}`.toLowerCase().includes(w))
			)
		];
		const rank = (e: Result) =>
			e.name.toLowerCase() === text.toLowerCase()
				? 0
				: e.name.toLowerCase().startsWith(words[0])
					? 1
					: 2;
		return found.sort((a, b) => rank(a) - rank(b));
	}
	function linked(batch: string[]): Result[] {
		const group = fitting.find((e) => e.type === socialIcons);
		const joined = batch.join(' ');
		const icons = group && socialBatch(joined);
		const social: Result[] =
			group &&
			icons &&
			'links' in icons &&
			(batch.length > 1 || icons.links.some((link) => link.platform !== 'link'))
				? [
						{
							key: 'icons',
							name: 'Add as Social icons',
							icon: group.icon,
							hint: 'One group',
							run: () => onpick(group, { href: joined })
						}
					]
				: [];
		const cards = batch.map((url) => ed.detect(url));
		const first = cards[0];
		if (batch.length > 1) {
			if (!first || cards.some((card) => !card)) return social;
			return [
				{
					key: 'batch',
					name: standalone ? `List of ${batch.length} links` : `Add ${batch.length} items`,
					icon: first.element.icon,
					hint: countNames(cards.map((card) => card!.element.name)),
					run: () => {
						const result = ed.addFromUrls(batch);
						if (!result || 'error' in result)
							return ed.say(result?.error ?? 'Could not add these links.');
						ed.say(`Added ${batch.length} items.`, {
							label: 'Undo',
							run: () => {
								ed.undo();
								document.querySelector<HTMLElement>('[data-plus]')?.focus();
							}
						});
						ondone();
					}
				},
				...social
			];
		}
		const href = batch[0];
		const source = sourceForUrl(href);
		const integration = apps.find((e) => e.key === `app-${source}`);
		const options: Result[] = [];
		if (integration && source)
			options.push({
				...integration,
				name: `Add from ${integration.name}`,
				drag: { app: source, initial: href },
				run: () => {
					app = { id: source, initial: href };
				}
			});
		if (first && !isSourceElement(first.element))
			options.push({
				key: 'link',
				drag: first,
				name: `Add as ${first.element.name}`,
				icon: first.element.icon,
				hint: '',
				run: () => onpick(first.element, first.settings)
			});
		const plain = fitting.find((e) => e.type.cardType === 'link');
		if (plain && plain !== first?.element && /^https?:/i.test(href))
			options.push({
				key: 'plain',
				drag: { element: plain, settings: { href } },
				name: 'Add as Link',
				icon: plain.icon,
				hint: '',
				run: () => onpick(plain, { href })
			});
		const tile = fitting.find((e) => e.type.type === 'bigsocial');
		const settings = bigSocialSettings(href);
		if (tile && settings && first?.element !== tile)
			options.push({
				key: 'tile',
				drag: { element: tile, settings },
				name: 'Add as Big social icon',
				icon: tile.icon,
				hint: 'One destination',
				run: () => onpick(tile, settings)
			});
		return [...options, ...social];
	}
	const results = $derived.by((): Result[] => {
		if (!text || batchError) return [];
		const contact = contactAddress(text);
		const button = fitting.find((e) => e.type.cardType === 'button');
		if (contact && button)
			return [
				{
					key: 'contact',
					drag: { element: button, settings: { href: contact.href, text } },
					name: 'Add as Button',
					icon: button.icon,
					hint: contact.kind,
					run: () => onpick(button, { href: contact.href, text })
				}
			];
		if (!links) return named();
		return typed?.bare ? [...named(), ...linked(links)] : linked(links);
	});
	$effect(() => {
		if (active >= results.length) active = 0;
		resultsList?.children[active]?.scrollIntoView({ block: 'nearest' });
	});
	function tileKeys(event: KeyboardEvent) {
		const list = event.currentTarget as HTMLElement;
		if (event.key.length === 1 && event.key !== ' ' && !event.metaKey && !event.ctrlKey)
			return field?.querySelector('input')?.focus();
		const tiles = [...list.querySelectorAll<HTMLElement>('[data-tile]')];
		const at = tiles.indexOf(event.target as HTMLElement);
		if (at < 0) return;
		const { key } = event;
		if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) return;
		event.preventDefault();
		const step = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
		let next = at + step;
		if (key === 'ArrowUp' || key === 'ArrowDown') {
			// Follow the visual column through partially filled group rows.
			const here = tiles[at];
			while (tiles[next]?.offsetTop === here.offsetTop) next += step;
			while (
				tiles[next + step] &&
				tiles[next + step].offsetTop === tiles[next]?.offsetTop &&
				Math.abs(tiles[next + step].offsetLeft - here.offsetLeft) <
					Math.abs(tiles[next].offsetLeft - here.offsetLeft)
			)
				next += step;
		}
		if (next < 0) return field?.querySelector('input')?.focus();
		tiles[next]?.focus();
	}
</script>

{#snippet tiles(entries: Result[], wide = false)}
	<div class={['grid gap-1', wide ? 'grid-cols-2 md:grid-cols-3' : 'grid-cols-3 md:grid-cols-4']}>
		{#each entries as entry (entry.key)}
			<button
				data-tile={entry.key}
				type="button"
				class="hover:bg-base-100 dark:hover:bg-base-900 group/tile flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center text-xs"
				onpointerdown={(e) => !locked && entry.drag && onlift(e, entry.name, entry.drag)}
				onclick={entry.run}
			>
				<span
					aria-hidden="true"
					class={[
						'bg-base-100 dark:bg-base-900 grid w-full place-items-center overflow-hidden rounded-xl group-hover/tile:-translate-y-0.5 motion-safe:transition-transform',
						wide ? 'aspect-[1.8]' : 'h-12'
					]}
				>
					{#if wide}<SectionSample kind={entry.key.slice(7)} />{:else}<Icon
							img={entry.icon}
							size={22}
						/>{/if}
				</span>
				<span class="line-clamp-2 max-w-full wrap-anywhere">{entry.name}</span>
			</button>
		{/each}
	</div>
{/snippet}
{#snippet browse(value: string)}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain" onkeydown={tileKeys}>
		{#if value === 'layouts'}{@render tiles(layoutEntries, true)}
		{:else}
			{#each groups as group, index (group.name)}
				<section data-group={group.name} aria-label={group.name}>
					{#if index || group.name !== 'Basics'}<h3
							class="text-base-500 px-1 pt-3 pb-0.5 text-xs font-medium"
						>
							{group.name}
						</h3>{/if}
					{@render tiles(group.entries)}
				</section>
			{/each}
		{/if}
	</div>
{/snippet}
{#snippet destinationLabel()}
	{#if context}
		{@const label = ed.splitSlot
			? 'Replace side'
			: ed.cardSlot?.card === 'replace'
				? 'Replace item'
				: target?.collection && (app || text || tab === 'content')
					? `Adding to ${contextName}`
					: target?.entry === 'before'
						? `Before ${contextName}`
						: `After ${contextName}`}
		<div class={['flex min-w-0 items-center text-xs', app && 'mb-2']}>
			{#if target?.entry === 'global'}<Button
					size="sm"
					variant="secondary"
					class="h-8 min-w-0 gap-1 px-2 text-xs"
					aria-label={`${label}, clear selection`}
					onclick={clearContext}
				>
					<span class="truncate">{label}</span><Icon img={X} size={14} />
				</Button>{:else}<span class="truncate px-1 font-medium">{label}</span>{/if}
		</div>
	{/if}
{/snippet}
{#if kind === 'page'}<NewPage {ed} {ondone} />
{:else if app}
	{@render destinationLabel()}
	<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
		{#key app}<Integration
				{ed}
				app={app.id}
				target={destination}
				initial={app.initial}
				onback={() => {
					app = undefined;
				}}
				onchoose={integrate}
			/>{/key}
	</div>
{:else}
	<div bind:this={field} class="flex min-h-0 flex-1 flex-col gap-2">
		<Input
			type="search"
			aria-label="Search, or paste a link"
			aria-controls={text ? resultsId : undefined}
			aria-activedescendant={results[active] ? `${resultsId}-${active}` : undefined}
			placeholder="Search or paste links"
			class="max-md:text-base"
			enterkeyhint="go"
			autocomplete="off"
			autocapitalize="off"
			data-autofocus
			bind:value={query}
			onpaste={pasteAddresses}
			oninput={() => (active = 0)}
			onkeydown={(event) => {
				if (event.isComposing) return;
				if (event.key === 'Enter' && results[active]) {
					event.preventDefault();
					results[active].run();
				} else if (text && results.length && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
					event.preventDefault();
					active =
						(active + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
				} else if (!text && event.key === 'ArrowDown') {
					event.preventDefault();
					field?.querySelector<HTMLElement>('[data-tile]')?.focus();
				}
			}}
		/>
		{@render destinationLabel()}
		{#if text}
			<ul
				id={resultsId}
				bind:this={resultsList}
				role="listbox"
				aria-label="Results"
				class="grid min-h-0 flex-1 content-start gap-0.5 overflow-y-auto overscroll-contain"
			>
				{#each results as result, index (result.key)}
					<li id={`${resultsId}-${index}`} role="option" aria-selected={index === active}>
						<button
							type="button"
							class={[
								'hover:bg-base-100 dark:hover:bg-base-900 rounded-ui flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-2.5 text-left text-[.8125rem]',
								index === active && 'bg-base-100 dark:bg-base-900'
							]}
							onpointerdown={(e) => !locked && result.drag && onlift(e, result.name, result.drag)}
							onclick={result.run}
						>
							<Icon img={result.icon} size={17} class="shrink-0 opacity-70" /><span
								class="truncate"
							>
								{result.name}
							</span><span class="text-base-500 ml-auto truncate text-xs">{result.hint}</span>
							{#if index === active}<Icon
									img={CornerDownLeft}
									size={14}
									class="shrink-0 opacity-50"
								/>{/if}
						</button>
					</li>
				{:else}<li class="text-base-500 p-3 text-sm">
						<span role="status">
							{batchError || (links ? 'This address can’t be added here.' : 'No matches here.')}
						</span>
					</li>{/each}
			</ul>
		{:else if locked}{@render browse('content')}
		{:else}
			<Tabs
				items={[
					{ value: 'content', label: 'Content' },
					{ value: 'layouts', label: 'Layouts' }
				]}
				bind:value={tab}
				label="Add"
				class="flex min-h-0 flex-1 flex-col [&_[role=tab]]:flex-1 [&>[role=tablist]]:w-full [&>[role=tabpanel]]:min-h-0 [&>[role=tabpanel]]:flex-1 [&>[role=tabpanel]]:flex-col [&>[role=tabpanel]]:pt-2 [&>[role=tabpanel]:not([hidden])]:flex"
			>
				{#snippet children(value)}{#if value === tab}{@render browse(value)}{/if}{/snippet}
			</Tabs>
		{/if}
	</div>
{/if}
