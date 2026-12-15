<script lang="ts">
	// Add a card, a section (Advanced only), or a page.
	import { Button, Icon, Input } from '@atmo-dev/kit';
	import { feedNames, newFeed, type FeedSource } from '../../page/feed.ts';
	import {
		CalendarDays,
		CornerDownLeft,
		Image,
		TextInitial,
		MessageCircle,
		Newspaper,
		Rss,
		type IconNode
	} from '@sketchyicons/svelte';
	import { maxPastedLinks } from '../paste-links.ts';
	import { contactAddress, countNames, typedLinks } from '../add-search.ts';
	import SectionBrowser from './SectionBrowser.svelte';
	import { splitSide } from '../../page/split.ts';
	import { addMenuPage } from '../header.ts';
	import type { AddKind, EditorState } from '../editor.svelte.ts';
	import { bigSocialSettings, pasteAddresses, socialBatch } from '../social.ts';
	import { GROUPS, matches, socialIcons, type Element } from '../registry.ts';
	import { platformSvg } from '../../page/platforms.ts';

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

	const resultsId = $props.id();
	let query = $state('');
	let active = $state(0);
	let title = $state('');
	let list = $state<HTMLElement>();
	const offerFeeds = $derived(ed.canAddFeed);
	let fitting = $derived(
		ed.fitting.filter(
			(entry) =>
				!offerFeeds ||
				!['publicationList', 'blueskyFeed', 'upcomingEvents', 'rssFeed'].includes(
					entry.type.cardType
				)
		)
	);
	function liveCard(kind: FeedSource['kind'], icon: IconNode, keywords: string) {
		return {
			key: `feed-${kind}`,
			name: feedNames[kind],
			icon,
			keywords,
			hint: 'Live',
			run: () => {
				ed.openFeed(newFeed(kind));
				ondone();
			}
		};
	}
	const live = $derived(
		offerFeeds
			? [
					liveCard('blog', Newspaper, 'publication articles writing'),
					liveCard('posts', MessageCircle, 'timeline social'),
					liveCard('events', CalendarDays, 'calendar rsvp meetup'),
					liveCard('rss', Rss, 'atom news')
				]
			: []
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
	let groups = $derived(
		[GROUPS[0], 'Live', ...GROUPS.slice(1)]
			.map((name) => ({
				name,
				entries:
					name === 'Live'
						? live
						: [
								...(name === GROUPS[0] ? originalSide : []),
								...fitting
									.filter((entry) => entry.group === name)
									.map((entry) => ({
										key: entry.type.type,
										name: entry.name,
										icon: entry.icon,
										run: () => onpick(entry)
									}))
							]
			}))
			.filter((group) => group.entries.length)
	);

	type Result = { key: string; name: string; icon: IconNode; hint: string; run: () => void };
	let text = $derived(query.trim());
	const typed = $derived(typedLinks(text));
	const links = $derived(typed?.links ?? null);
	const contact = $derived(contactAddress(text));
	const batchError = $derived(
		links && links.length > maxPastedLinks
			? `Paste up to ${maxPastedLinks} links at once.`
			: links && links.length > 1 && ed.splitSlot
				? 'Paste one link at a time into a Split.'
				: links && links.length > 1 && ed.cardSlot
					? 'A Card section holds one card. Paste one link.'
					: ''
	);
	/** Cards, live lists and the Split's own side by name. */
	function named(): Result[] {
		const words = text.toLowerCase().split(/\s+/);
		const rank = (name: string) => (name.toLowerCase().startsWith(words[0]) ? 0 : 1);
		const found: Result[] = fitting
			.filter((entry) => matches(entry, words))
			.sort((a, b) => rank(a.name) - rank(b.name))
			.map((entry) => ({
				key: entry.type.type,
				name: entry.name,
				icon: entry.icon,
				hint: entry.group,
				run: () => onpick(entry)
			}));
		found.unshift(
			...originalSide.filter((entry) =>
				words.every((word) => entry.name.toLowerCase().includes(word))
			),
			...live.filter((entry) =>
				words.every((word) =>
					`live list feed sources ${entry.name.toLowerCase()} ${entry.keywords}`.includes(word)
				)
			)
		);
		// Keep exact single-card searches (Event, Bluesky post) ahead of a live list.
		const exact = found.findIndex((entry) => entry.name.toLowerCase() === text.toLowerCase());
		if (exact > 0) found.unshift(...found.splice(exact, 1));
		return found;
	}
	/** What the addresses in the field can become. */
	function linked(batch: string[]): Result[] {
		const group = fitting.find((entry) => entry.type === socialIcons);
		const joined = batch.join(' ');
		const icons = group && socialBatch(joined);
		// One ordinary website is a link, not a group of social icons.
		const social: Result[] =
			group &&
			icons &&
			'links' in icons &&
			(batch.length > 1 || icons.links.some((link) => link.platform !== 'link'))
				? [
						{
							key: 'icons',
							name:
								batch.length === 1
									? 'Add as Social icons'
									: `Add ${batch.length} links as Social icons`,
							icon: group.icon,
							hint: 'One group',
							run: () => onpick(group, { href: joined })
						}
					]
				: [];
		const cards = batch.map((url) => ed.detect(url));
		const first = cards[0];
		if (!first || cards.some((card) => !card)) return batch.length > 1 ? social : [];
		if (batch.length > 1)
			return [
				{
					key: 'batch',
					name: `Add ${batch.length} cards`,
					icon: first.element.icon,
					hint: countNames(cards.map((card) => card!.element.name)),
					run: () => {
						const result = ed.addFromUrls(batch);
						if (!result || 'error' in result)
							return ed.say(result?.error ?? 'Could not add these links.');
						ed.say(`Added ${batch.length} cards.`, {
							label: 'Undo',
							run: () => {
								ed.undo();
								// The cards that held the focus are gone.
								document.querySelector<HTMLElement>('[data-plus]')?.focus();
							}
						});
						ondone();
					}
				},
				...social
			];
		const href = batch[0];
		const options: Result[] = [
			{
				key: 'link',
				name: `Add as ${first.element.name}`,
				icon: first.element.icon,
				hint: '',
				run: () => onpick(first.element, first.settings)
			}
		];
		// Keep the plain link one arrow away from the detected card.
		const plain = fitting.find((entry) => entry.type.cardType === 'link');
		if (plain && plain !== first.element && /^https?:/i.test(href)) {
			options.push({
				key: 'plain',
				name: 'Add as Link',
				icon: plain.icon,
				hint: '',
				run: () => onpick(plain, { href })
			});
		}
		const tile = fitting.find((entry) => entry.type.type === 'bigsocial');
		const settings = bigSocialSettings(href);
		if (tile && settings && first.element !== tile)
			options.push({
				key: 'tile',
				name: 'Add as Big social icon',
				icon: tile.icon,
				hint: 'One destination',
				run: () => onpick(tile, settings)
			});
		return [...options, ...social];
	}
	let results = $derived.by((): Result[] => {
		if (!text || batchError) return [];
		if (contact) {
			const button = fitting.find((entry) => entry.type.cardType === 'button');
			if (button)
				return [
					{
						key: 'contact',
						name: 'Add as Button',
						icon: button.icon,
						hint: contact.kind,
						run: () => onpick(button, { href: contact.href, text })
					}
				];
		}
		if (!links) return named();
		// plyr.fm is a card name as well as an address: names first, the link right below.
		return typed?.bare ? [...named(), ...linked(links)] : linked(links);
	});
	/** Why nothing is offered, and the way on. */
	const empty = $derived(
		batchError
			? batchError
			: ed.section?.preset === 'gallery'
				? `Add photos or link a Grain gallery. ${
						ed.several
							? 'Use Add → Sections for other content.'
							: 'For text and other sections, choose Advanced in Structure.'
					}`
				: links
					? 'This address can’t be added here.'
					: `No cards match “${text.length > 40 ? `${text.slice(0, 40)}…` : text}”.`
	);
	let field = $state<HTMLElement>();
	// The popover grows upwards from the Add button: keep the height the cards had while
	// results are shown, so the field being typed into stays where it is.
	let browse = $state(0);
	let held = $state(0);
	$effect(() => {
		if (browse) held = browse;
	});
	function clear() {
		field?.querySelector('input')?.focus();
		// The button disappears with its message: let the click finish first, or the
		// popover takes a click on a removed element for one outside it and closes.
		setTimeout(() => {
			query = '';
			active = 0;
		});
	}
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
		// Typing while on a tile continues in the search field.
		if (event.key.length === 1 && event.key !== ' ' && !event.metaKey && !event.ctrlKey)
			return field?.querySelector('input')?.focus();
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
	const line = `flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-ui px-2.5 text-left text-[.8125rem] outline-accent-700 focus-visible:outline-2 dark:outline-accent-300 ${hover}`;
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
							class="flex items-center gap-1.5 text-sm font-bold tabular-nums max-[380px]:gap-1 max-[380px]:text-xs"
						>
							{#each ['12d', '08h', '30m'] as part (part)}<span>
									{part.slice(0, -1)}<small class="font-normal opacity-60">{part.slice(-1)}</small>
								</span>{/each}
						</span>
					{:else if !wide && entry.key === 'bigsocial'}<span
							class="bg-accent-500 grid size-14 place-items-center rounded-xl p-3 [&_svg]:size-full [&_svg]:fill-white"
						>
							{@html platformSvg('bluesky')}
						</span>
					{:else if !wide && entry.name === 'Social icons'}<span class="flex -space-x-0.5">
							{#each ['bluesky', 'github', 'instagram'] as platform, i (platform)}<span
									class={[
										'grid size-7 place-items-center rounded-full p-1.5 text-white max-[380px]:size-6 max-[380px]:p-1 [&_svg]:size-full [&_svg]:fill-current',
										i === 1 ? 'bg-base-800' : 'bg-accent-500'
									]}
								>
									{@html platformSvg(platform)}
								</span>{/each}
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
				id={resultsId}
				bind:this={resultsList}
				role="listbox"
				aria-label="Results"
				class="-mx-1 grid min-h-0 flex-1 content-start gap-0.5 overflow-y-auto overscroll-contain px-1 sm:max-h-[max(20rem,var(--held))] sm:min-h-(--held) sm:flex-none"
				style:--held={held ? `${held}px` : undefined}
			>
				{#each results as result, index (result.key)}
					{@const on = index === active}
					<li id={`${resultsId}-${index}`} role="option" aria-selected={on}>
						<button
							type="button"
							class={[line, on && 'bg-base-100 dark:bg-base-950']}
							onclick={result.run}
						>
							<Icon img={result.icon} size={17} class="shrink-0 opacity-70" />
							<span class="truncate">{result.name}</span>
							<span
								class={[
									'text-base-600 dark:text-base-400 ml-auto text-xs',
									result.key === 'batch' ? 'min-w-0 flex-1 truncate text-right' : 'shrink-0'
								]}
							>
								{result.hint}
							</span>
							{#if on}<Icon img={CornerDownLeft} size={14} class="shrink-0 opacity-50" />{/if}
						</button>
					</li>
				{:else}
					<li
						class="text-base-600 dark:text-base-400 grid justify-items-start gap-1 px-2.5 py-3 text-[.8125rem]"
					>
						<span role="status">{empty}</span>
						{#if !batchError}<Button variant="ghost" size="sm" class="-ml-3" onclick={clear}>
								Show all cards
							</Button>{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<div bind:clientHeight={browse} class="flex min-h-0 flex-1 flex-col gap-2">
				<div
					class="-mx-1 flex shrink-0 flex-wrap gap-0.5 px-1 max-[420px]:grid max-[420px]:grid-cols-4"
				>
					{#each [{ name: 'All' }, ...groups] as group (group.name)}
						<Button
							variant="ghost"
							size="sm"
							aria-pressed={group.name === (category || 'All')}
							class="text-base-600 dark:text-base-400 aria-pressed:bg-base-200 dark:aria-pressed:bg-base-700 aria-pressed:text-base-950 h-8 shrink-0 rounded-full px-2.5 text-xs max-[420px]:px-1 max-md:px-2 dark:aria-pressed:text-white"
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
							{@render tiles(false, group.entries)}
						</section>
					{/each}
				</div>
			</div>
		{/if}
	</div>
{:else if kind === 'sections'}
	{#if ed.several}<SectionBrowser {ed} {ondone} />{/if}
{:else}
	<form
		class="flex gap-2"
		onsubmit={(event) => {
			event.preventDefault();
			if (title.trim() && addMenuPage(ed, title)) ondone();
		}}
	>
		<Input aria-label="Page title" placeholder="Page title" data-autofocus bind:value={title} />
		<Button type="submit" class="shrink-0" disabled={!title.trim()}>Add page</Button>
	</form>
{/if}
