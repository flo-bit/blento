<script lang="ts">
	import type { PickerItem } from '../picker-drag.ts';
	import { tick, untrack } from 'svelte';
	import { Button, Icon, Input, Tabs } from '@atmo-dev/kit';
	import {
		CircleUser,
		PanelTop,
		FilePlus,
		Sticker,
		LayoutTemplate,
		Images,
		Music,
		CornerDownLeft,
		Image,
		TextInitial,
		X,
		type IconNode
	} from '@sketchyicons/svelte';
	import { cardKind } from '../compose.ts';
	import { layoutGroups, layouts } from '../add-layouts.ts';
	import { masthead, showHeader, showProfile } from '../header.ts';
	import { maxPastedLinks, needsDisclosure } from '../paste-links.ts';
	import {
		accountInput,
		albumChoice,
		contactAddress,
		countNames,
		linkChoices,
		typedLinks
	} from '../add-search.ts';
	import { articlePaste, singleArticleInput } from '../article-input.ts';
	import { availableContent } from '../available-content.ts';
	import SectionSample from './SectionSample.svelte';
	import { AUTO } from '../../page/look.ts';
	import { splitSide } from '../../page/split.ts';
	import NewPage from './NewPage.svelte';
	import type { AddKind, EditorState } from '../editor.svelte.ts';
	import { bigSocialSettings, pasteAddresses, platformQuery, socialBatch } from '../social.ts';
	import {
		FAMILIES,
		GROUP_WORDS,
		elementOf,
		familyOf,
		matches,
		socialIcons,
		tileName,
		type Element,
		type Group
	} from '../registry.ts';
	import { logoOf, TILE_LOGOS, type TileLogo } from '../tile-logos.ts';
	import { alsoReads, contentNames, families, groupTiles } from '../add-tiles.ts';
	import TileMark from './TileMark.svelte';
	import PickerArt from './picker-art/PickerArt.svelte';
	import PickerHeader from './PickerHeader.svelte';
	import { youtubeChannel } from '#lib/page/youtube-channel.ts';
	import VideoPicker from './VideoPicker.svelte';
	import ChannelChoices from './ChannelChoices.svelte';
	import MusicExample from './MusicExample.svelte';
	import { musicCard } from '../music-link.ts';
	import ActionRow from './ActionRow.svelte';
	import { integrationTarget, changed } from '../placement.ts';
	import { kindOf } from '../document.ts';
	import {
		integrationEntries,
		appOf,
		isSourceElement,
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
		ondone,
		onclose
	}: {
		ed: EditorState;
		kind: AddKind;
		onchoose: (kind: AddKind) => void;
		/** `prefill` starts a link dialog with this address (instagram.com/). */
		onpick: (element: Element, settings?: Record<string, unknown>, prefill?: string) => void;
		onlayout: (layout: (typeof layouts)[number]) => void;
		onlift: (event: PointerEvent, name: string, item: PickerItem) => void;
		/** Reopened after a drop: the app or the tile's variants, for the captured destination. */
		initialApp?: { id?: string; family?: string; initial?: string; category?: 'music' | 'gallery' };
		ondone: () => void;
		onclose: () => void;
	} = $props();
	const resultsId = $props.id();
	let query = $state(
		untrack(() => (!initialApp?.id && !initialApp?.family ? (initialApp?.initial ?? '') : ''))
	);
	const paste = articlePaste();
	let uncertainPaste = $state(false);
	let active = $state(0);
	let tab = $state(untrack(() => (kind === 'sections' ? 'layouts' : 'content')));

	let field = $state<HTMLElement>();
	let resultsList = $state<HTMLElement>();
	let appPanel = $state<HTMLElement>();
	let category = $state<'music' | 'gallery' | undefined>(untrack(() => initialApp?.category));
	const inMusic = $derived(category === 'music');
	const trail: { key: string; top: number }[] = [];
	async function choose(entry: Result, index?: number) {
		if (index !== undefined) active = index;
		const scroller = field?.querySelector('[data-choices]');
		const previous = category;
		const top = scroller?.scrollTop ?? 0;
		entry.run();
		if (!family && !app && previous === category) return;
		trail.push({ key: entry.key, top });
		await tick();
		// Honor the app's preferred field without summoning a touch keyboard on open.
		const preferred = matchMedia('(pointer: fine)').matches
			? (appPanel ?? field)?.querySelector<HTMLElement>('[data-autofocus]')
			: null;
		(preferred ?? document.getElementById(`${resultsId}-back`))?.focus({ preventScroll: true });
	}
	async function back() {
		if (app || family) app = family = undefined;
		else {
			category = undefined;
			query = '';
			active = 0;
		}
		const returnTo = trail.pop();
		await tick();
		const scroller = field?.querySelector('[data-choices]');
		if (!scroller) return;
		const trigger =
			returnTo &&
			scroller.querySelector<HTMLElement>(`[data-choice="${CSS.escape(returnTo.key)}"]`);
		if (returnTo) scroller.scrollTop = returnTo.top;
		// Search owns the active descendant and handles arrows and Enter.
		const focus =
			(resultsList || !trigger) && matchMedia('(pointer: fine)').matches
				? field?.querySelector('input')
				: (trigger ?? field?.querySelector<HTMLElement>('[data-choice]'));
		focus?.focus({ preventScroll: true });
		trigger?.scrollIntoView({ block: 'nearest' });
	}
	let app = $state<{ id: string; initial?: string } | undefined>(
		untrack(() => (initialApp?.id ? { id: initialApp.id, initial: initialApp.initial } : undefined))
	);
	/** A tile with several variants, opened to choose one. */
	let family = $state<{ key: string; prefill?: string } | undefined>(
		untrack(() =>
			initialApp?.family ? { key: initialApp.family, prefill: initialApp.initial } : undefined
		)
	);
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
	const grouped = $derived(!!target?.collection && cardKind(target.collection) === 'carousel');
	const channels = $derived(
		!!target && destination.feeds && !ed.splitSlot && ed.cardSlot?.card !== 'replace'
	);
	function integrate(choice: IntegrationChoice) {
		if (!ed.validAdd) {
			ed.say(changed);
			return ondone();
		}
		if (choice.kind === 'card') return onpick(choice.element, choice.settings);
		else if (
			standalone ||
			(target?.implicit &&
				!['grid', 'links', 'canvas', 'carousel'].includes(cardKind(target.collection!)) &&
				!(gallery && choice.feed.sources[0].mediaOnly))
		) {
			if (!ed.addList(choice.feed)) ed.say(changed);
		} else {
			const result = ed.addFeedRow(
				target?.collection && kindOf(target.collection) === 'links'
					? { ...choice.feed, presentation: 'list' }
					: choice.feed
			);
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
		logo?: TileLogo;
		hint: string;
		keywords?: string;
		group?: Group;
		/** Where a layout sits in the Layouts tab. */
		section?: (typeof layoutGroups)[number];
		drag?: PickerItem;
		run: () => void;
	};
	// Keep RSS as a separate source in the source editor, not in the creation picker.
	const apps = $derived(
		integrationEntries(destination)
			.filter(({ id }) => id !== 'rss')
			.map(({ id, name, icon, keywords, group }): Result => ({
				key: `app-${id}`,
				drag: { app: id },
				name,
				icon,
				logo: TILE_LOGOS[`app-${id}`],
				keywords: `${keywords} ${group} ${GROUP_WORDS[group]}`,
				group,
				hint: id === 'articles' ? 'Article, blog or RSS feed' : group,
				run: () => {
					app = { id };
				}
			}))
	);
	async function reveal(part: 'profile' | 'header') {
		if (!ed.validAdd) ed.say(changed);
		else if (part === 'profile') showProfile(ed);
		else showHeader(ed);
		ondone();
		await tick();
		const selector =
			part === 'profile'
				? '[data-profile-editor] [aria-label="Edit profile"]'
				: '[data-menu-action]';
		const button = document.querySelector<HTMLElement>(selector);
		button?.scrollIntoView({ block: 'center' });
		button?.focus({ preventScroll: true });
	}
	const fixed = $derived.by((): Result[] => {
		// These are unique, fixed-position page components, not draggable sections.
		if (target?.entry !== 'global' || ed.contentOnly) return [];
		const { hasProfile, hasHeader } = masthead(ed);
		const entries: Result[] = [];
		if (!hasProfile)
			entries.push({
				key: 'layout-profile',
				name: 'Profile',
				keywords: 'layout name bio avatar restore',
				icon: CircleUser,
				hint: 'Layout',
				run: () => reveal('profile')
			});
		if (!hasHeader)
			entries.push({
				key: 'layout-header',
				name: 'Header',
				keywords: 'layout navigation menu restore',
				icon: PanelTop,
				hint: 'Layout',
				run: () => reveal('header')
			});
		return entries;
	});
	const layoutEntries = $derived(
		locked
			? []
			: [
					...fixed,
					...layouts
						.filter(({ id }) => id !== 'projects' || ed.projects)
						.map((layout) => ({
							key: `layout-${layout.id}`,
							section: layout.group,
							name: layout.name,
							keywords: layout.keywords,
							drag: { layout },
							icon: LayoutTemplate,
							hint: 'Layout',
							run: () => onlayout(layout)
						}))
				]
	);
	const layoutSections = $derived(
		layoutGroups
			.map((name) => ({
				name,
				entries: layoutEntries.filter((entry: Result) => entry.section === name)
			}))
			.filter((group) => group.entries.length)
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
						keywords: 'creative visual page',
						icon: Sticker,
						group: 'Creative' as const,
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
				group: 'Basics',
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
		logo: logoOf(entry.type.type, entry.family),
		hint: entry.group,
		group: entry.group,
		drag: { element: entry },
		run: () => onpick(entry)
	});
	/** One tile per service. A tile with one fitting variant adds it at once. */
	const tilesByFamily = $derived.by(() => {
		return [...families(fitting)].map(([key, members]): Result => {
			const [first] = members;
			if (members.length === 1)
				return {
					...item(first),
					key,
					name: tileName(first, true),
					logo: logoOf(key, first.family) ?? logoOf(first.type.type)
				};
			return {
				key,
				name: FAMILIES[key] ?? tileName(first),
				icon: first.icon,
				logo: TILE_LOGOS[key],
				hint: first.group,
				group: first.group,
				drag: { family: key },
				run: () => {
					family = { key };
				}
			};
		});
	});
	const owner = $derived(ed.publications ? ed.did : undefined);
	const endpoint = $derived(ed.ownerPds?.());
	let available = $state.raw<readonly string[]>([]);
	$effect(() => {
		const account = owner;
		const repo = endpoint;
		const editor = ed;
		available = [];
		if (!account || !repo) return;
		const controller = new AbortController();
		void untrack(() => availableContent(editor, controller.signal))
			.then((ids) => {
				if (!controller.signal.aborted && owner === account && endpoint === repo && ed === editor)
					available = ids;
			})
			.catch(() => {}); // Optional account hints. Choices never depend on this read.
		return () => controller.abort();
	});
	const music: Result = {
		key: 'music',
		name: 'Music',
		icon: Music,
		drag: { category: 'music' },
		hint: '',
		run: () => {
			if (inMusic) field?.querySelector('input')?.focus();
			category = 'music';
			query = '';
			active = 0;
		}
	};
	const galleryChoices = $derived.by((): Result[] => {
		const layout = layoutEntries.find((entry) => entry.key === 'layout-gallery');
		const grain = apps.find((entry) => entry.key === 'app-grain');
		return [
			...(layout ? [{ ...layout, name: 'Gallery layout', icon: Images }] : []),
			...(grain ? [{ ...grain, name: 'Grain gallery' }] : [])
		];
	});
	const galleryTile = $derived.by((): Result[] => {
		if (!galleryChoices.length) return [];
		const only = galleryChoices.length === 1 ? galleryChoices[0] : undefined;
		return [
			{
				key: 'gallery',
				name: gallery && only?.key === 'app-grain' ? 'Grain' : 'Gallery',
				icon: Images,
				hint: '',
				drag: only?.drag ?? { category: 'gallery' },
				run: only?.run ?? (() => (category = 'gallery'))
			}
		];
	});
	const songs = $derived(tilesByFamily.filter((tile) => tile.group === 'Music'));
	const livestream = $derived(fitting.find((e) => e.type.type === 'latestLivestream'));
	// Listening history still needs its own setup, not a song link. Now accepts only these tiles.
	const listening = $derived(
		songs.filter((entry) =>
			['listenbrainz', 'recentTealFMPlays', 'recentRockskyPlays'].includes(entry.key)
		)
	);
	const services = $derived(songs.filter((entry) => !listening.includes(entry)));
	const collection = $derived(fitting.some((e) => e.type.cardType === 'plyr-fm-collection'));
	async function tryAlbum(href: string) {
		query = href;
		active = 0;
		await tick();
		resultsList?.querySelector('button')?.focus();
	}
	const groups = $derived.by(() => {
		if (category === 'gallery') return [{ name: 'Gallery', entries: galleryChoices }];
		if (inMusic) return listening.length ? [{ name: 'Listening history', entries: listening }] : [];
		return groupTiles<Result>([
			...originalSide,
			...tilesByFamily,
			...apps,
			...galleryTile,
			...(songs.length ? [music] : []),
			...extras.filter((e) => e.key === 'sticker')
		]).map(({ name, entries }) => ({
			name,
			entries: entries.map((entry) => ({
				...entry,
				name:
					destination.kind === 'gallery' && entry.key === 'app-bluesky'
						? entry.name
						: (contentNames[entry.key] ?? entry.name),
				logo: entry.key === 'github' ? entry.logo : undefined
			}))
		}));
	});
	const members = $derived(family ? fitting.filter((e) => familyOf(e) === family!.key) : []);
	// Lists accept feeds without supporting individual video cards.
	const channelOnly = $derived(
		channels &&
			family?.key === 'video' &&
			!members.length &&
			family.prefill &&
			youtubeChannel(family.prefill)
	);
	// A family can lose its fitting variants when the destination changes.
	$effect(() => {
		if (family && !members.length && !channelOnly) family = undefined;
	});
	const text = $derived(query.trim());
	const typed = $derived(typedLinks(text));
	const links = $derived(typed?.links);
	const sensitive = $derived(links?.some(needsDisclosure));
	const publicLink = $derived(
		sensitive && links?.length === 1 && !inMusic && fitting.find((e) => e.type.cardType === 'link')
	);
	const batchError = $derived(
		links && links.length > maxPastedLinks
			? `Paste up to ${maxPastedLinks} links at once.`
			: links && links.length > 1 && (ed.splitSlot || ed.cardSlot?.card === 'replace')
				? 'Paste one link at a time here.'
				: ''
	);
	function named(): Result[] {
		const words = text.toLowerCase().split(/\s+/);
		const matching = fitting.filter((e) => matches(e, words));
		const found: Result[] = matching
			.filter((e) => e.family !== 'video' && !musicCard(e.type.cardType))
			.map(item);
		// Searching by service should open the same input as searching for Music.
		const players = matching.filter((e) => musicCard(e.type.cardType));
		if (players.length)
			found.unshift({
				...music,
				group: 'Music',
				hint: players.length === 1 ? players[0].name : ''
			});
		const video = tilesByFamily.find((tile) => tile.key === 'video');
		if (video && matching.some((e) => e.family === 'video')) found.unshift(video);
		if (inMusic) return found.filter((entry) => entry.group === 'Music');
		const has = (w: string, e: Result) => `${e.name} ${e.keywords ?? ''}`.toLowerCase().includes(w);
		const appsFound = apps.filter((e) => words.every((w) => has(w, e)));
		// Former entries (Latest post, Blog posts, My RSVPs) lead to the app that offers them.
		const former = ed.fitting
			.filter((e) => isSourceElement(e) && matches(e, words))
			.flatMap((e): Result[] => {
				const owner = apps.find((a) => a.key === `app-${appOf(e)}`);
				if (!owner) return [];
				if (e.type.cardType === 'upcomingRsvps')
					return [{ ...item(e), hint: owner.name, logo: owner.logo }];
				if (appsFound.includes(owner)) return [];
				return [{ ...owner, key: `former-${e.type.type}`, name: e.name, hint: owner.name }];
			});
		const social = fitting.filter((e) => familyOf(e) === 'social');
		const platform = social.length ? platformQuery(text) : undefined;
		// “instagram”: the social icons, with the profile address started.
		const icons: Result[] = platform
			? social.map((e) => ({
					...item(e),
					hint: platform.title,
					drag: { element: e, prefill: platform.address },
					run: () => onpick(e, undefined, platform.address)
				}))
			: [];
		const rest = [...originalSide, ...appsFound, ...layoutEntries, ...extras].filter(
			(e: Result) => !appsFound.includes(e) && words.every((w) => has(w, e))
		);
		const all = [...icons, ...found, ...appsFound, ...former, ...rest].filter(
			(e, i, list) => list.findIndex((other) => other.key === e.key) === i
		);
		const rank = (e: Result) =>
			e.name.toLowerCase() === text.toLowerCase()
				? 0
				: e.name.toLowerCase().startsWith(words[0])
					? 1
					: 2;
		return all.sort((a, b) => rank(a) - rank(b));
	}
	function linked(batch: string[]): Result[] {
		const group = !inMusic && fitting.find((e) => e.type === socialIcons);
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
		if (batch.length > 1) {
			const cards = batch.map((url) => ed.detect(url, inMusic));
			const first = cards[0];
			if (!first || cards.some((card) => !card)) return social;
			return [
				{
					key: 'batch',
					name: standalone ? `List of ${batch.length} links` : `Add ${batch.length} items`,
					icon: first.element.icon,
					hint: countNames(cards.map((card) => card!.element.name)),
					run: () => {
						const result = ed.addFromUrls(batch, inMusic);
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
		const { direct: first, bluesky, articles, preferArticles } = linkChoices(ed, href, inMusic);
		const options: Result[] = bluesky ? lookup('bluesky', href) : [];
		if (!inMusic && channels && youtubeChannel(href))
			options.push({
				key: 'channel',
				name: 'YouTube channel',
				hint: 'Grid, carousel or latest video',
				icon: elementOf('youtubeVideo')!.icon,
				run: () => (family = { key: 'video', prefill: href })
			});
		const writing = articles ? lookup('articles', typed?.bare ? text : href) : [];
		if (preferArticles) options.push(...writing);
		if (first) {
			const { element } = first;
			const grain = element.type.cardType === 'grain-gallery';
			const album = albumChoice(first);
			const player = album ? { element, settings: { ...first.settings, look: AUTO } } : first;
			options.push({
				key: 'link',
				drag: grain ? { app: 'grain', initial: href } : player,
				name: album ? 'Add as plyr.fm player' : `Add as ${element.name}`,
				icon: element.icon,
				logo: logoOf(element.type.type, element.family),
				hint: album ? 'Auto' : '',
				run: () => integrate({ kind: 'card', ...player })
			});
			if (album) {
				const choice: Result = {
					key: 'album',
					drag: album,
					name: 'Add as Album',
					icon: element.icon,
					logo: logoOf(element.type.type, element.family),
					hint: 'plyr.fm',
					run: () => integrate({ kind: 'card', ...album })
				};
				if (inMusic) options.unshift(choice);
				else options.push(choice);
			}
		}
		// Another variant of the same service reads this link too (a repository's contributors).
		for (const other of inMusic ? [] : alsoReads(fitting, href, first?.element)) {
			options.push({
				key: `also-${other.element.type.type}`,
				drag: other,
				name: `Add as ${other.element.name}`,
				icon: other.element.icon,
				logo: logoOf(other.element.type.type, other.element.family),
				hint: '',
				run: () => onpick(other.element, other.settings)
			});
		}
		const plain = fitting.find((e) => e.type.cardType === 'link');
		if (plain && (!inMusic || first) && plain !== first?.element && /^https?:/i.test(href))
			options.push({
				key: 'plain',
				drag: { element: plain, settings: { href } },
				name: 'Add as Link',
				icon: plain.icon,
				hint: '',
				run: () => onpick(plain, { href })
			});
		if (inMusic) return options;
		if (!preferArticles) options.push(...writing);
		// Profiles make good social icons. A specific song, video or post is not a profile.
		if (first && !['link', 'bigsocial', 'githubProfile'].includes(first.element.type.cardType))
			return options;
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
	function lookup(id: 'articles' | 'bluesky', initial: string): Result[] {
		if (uncertainPaste || (id === 'articles' && !singleArticleInput(text))) return [];
		if (!integrationEntries(destination, initial).some((entry) => entry.id === id)) return [];
		const entry = apps.find((e) => e.key === `app-${id}`);
		return entry
			? [
					{
						...entry,
						key: `lookup-${id}`,
						name: id === 'articles' ? 'Find articles' : 'Add from Bluesky',
						drag: { app: id, initial },
						run: () => (app = { id, initial })
					}
				]
			: [];
	}
	const results = $derived.by((): Result[] => {
		if (!text || batchError || sensitive) return [];
		const contact = !inMusic && contactAddress(text);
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
		if (!inMusic && accountInput(text))
			return [...lookup('bluesky', text), ...lookup('articles', text)];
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
		if (next < 0)
			return (
				field?.querySelector('input') ?? document.getElementById(`${resultsId}-back`)
			)?.focus();
		tiles[next]?.focus();
	}
</script>

{#snippet tiles(entries: Result[], wide = false)}
	<div
		class={[
			'grid gap-1',
			wide
				? 'grid-cols-2 md:grid-cols-3'
				: entries.length === 2
					? 'grid-cols-2'
					: entries.length === 4
						? 'grid-cols-2 md:grid-cols-4'
						: 'grid-cols-3'
		]}
	>
		{#each entries as entry (entry.key)}
			<button
				data-tile={entry.key}
				data-choice={entry.key}
				title={available.includes(entry.key) ? 'On your account' : undefined}
				type="button"
				class={[
					'hover:bg-base-100 dark:hover:bg-base-900 group/tile flex min-w-0 cursor-pointer flex-col items-center rounded-xl px-1 text-center text-xs',
					wide ? 'gap-1.5 px-1.5 py-2' : 'gap-1 py-1.5'
				]}
				onpointerdown={(e) => !locked && entry.drag && onlift(e, entry.name, entry.drag)}
				onclick={() => choose(entry)}
			>
				<span
					aria-hidden="true"
					class={[
						'relative grid w-full place-items-center rounded-xl group-hover/tile:-translate-y-0.5 group-active/tile:translate-y-0 group-active/tile:scale-95 motion-safe:transition-transform',
						wide ? 'aspect-[1.84] overflow-hidden' : 'h-11'
					]}
				>
					<PickerArt tile={entry.key} layout={wide}>
						{#if wide}<SectionSample kind={entry.key.slice(7)} />{:else}<TileMark
								icon={entry.icon}
								logo={entry.logo}
							/>{/if}
					</PickerArt>
					{#if available.includes(entry.key)}<span class="text-base-500 absolute top-1 right-1">
							<Icon img={CircleUser} size={12} />
						</span>{/if}
				</span>
				<span class="line-clamp-2 max-w-full wrap-anywhere">{entry.name}</span>
			</button>
		{/each}
	</div>
{/snippet}
{#snippet browse(value: string)}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		data-choices
		class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))]"
		onkeydown={tileKeys}
	>
		{#if value === 'layouts'}
			{#if fixed.length}{@render tiles(fixed, true)}{/if}
			{#each layoutSections as group (group.name)}
				<section data-group={group.name} aria-label={group.name}>
					<h3 class="text-base-600 dark:text-base-400 px-1 pt-3 pb-0.5 text-xs font-medium">
						{group.name}
					</h3>
					{@render tiles(group.entries, true)}
				</section>
			{/each}
		{:else}
			{#if inMusic && services.length}
				<p class="text-base-600 dark:text-base-400 px-1 text-xs leading-relaxed text-balance">
					{services.map((entry) => entry.name).join(' · ')}
				</p>
			{/if}
			{#each groups as group (group.name)}
				<section data-group={group.name} aria-label={group.name}>
					{#if category !== 'gallery'}<h3
							class="text-base-600 dark:text-base-400 px-1 pt-3 pb-0.5 text-xs font-medium"
						>
							{group.name}
						</h3>{/if}
					{@render tiles(group.entries)}
				</section>
			{/each}
			{#if inMusic && collection}<MusicExample ontry={tryAlbum} />{/if}
		{/if}
	</div>
{/snippet}
{#snippet destinationLabel(compact = false)}
	{#if context}
		{@const label = ed.splitSlot
			? 'Replace side'
			: ed.cardSlot?.card === 'replace'
				? 'Replace item'
				: target?.collection && (app || family || text || tab === 'content')
					? `Adding to ${contextName}`
					: target?.entry === 'before'
						? `Before ${contextName}`
						: `After ${contextName}`}
		<div class="flex min-w-0 items-center text-xs">
			{#if target?.entry === 'global'}<Button
					size="sm"
					variant={compact ? 'ghost' : 'secondary'}
					class={[
						'min-w-0 gap-1 text-xs',
						compact ? 'text-base-500 -ml-1 h-6 px-1 font-normal' : 'h-8 px-2'
					]}
					aria-label={`${label}, clear selection`}
					onclick={clearContext}
				>
					<span class="truncate">{label}</span><Icon img={X} size={compact ? 12 : 14} />
				</Button>{:else}<span class={['truncate', compact ? 'text-base-500' : 'px-1 font-medium']}>
					{label}
				</span>{/if}
		</div>
	{/if}
{/snippet}
{#snippet header(title: string, icon: IconNode, logo: TileLogo | undefined)}
	<PickerHeader {title} {icon} {logo} backId={`${resultsId}-back`} onback={back} {onclose}>
		{@render destinationLabel(true)}
	</PickerHeader>
{/snippet}
{#if kind === 'page'}<NewPage {ed} {ondone} />
{:else if app}
	{@const entry = apps.find((e) => e.key === `app-${app!.id}`)}
	{@render header(entry?.name ?? 'Add', entry?.icon ?? FilePlus, entry?.logo)}
	<div bind:this={appPanel} class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
		{#key owner}{#key app}<Integration
					{ed}
					app={app.id}
					target={destination}
					initial={app.initial}
					onchoose={integrate}
				/>{/key}{/key}
	</div>
{:else if channelOnly}
	{@render header('YouTube channel', elementOf('youtubeVideo')!.icon, undefined)}
	<div bind:this={appPanel} class="grid min-h-0 gap-3 overflow-y-auto p-3">
		<ChannelChoices
			{grouped}
			channel={channelOnly}
			onfeed={(feed) => integrate({ kind: 'feed', feed })}
		/>
	</div>
{:else if family?.key === 'video' && members.length}
	{@render header('Video', members[0].icon, undefined)}
	<div bind:this={appPanel} class="min-h-0 overflow-y-auto p-3">
		<VideoPicker
			{ed}
			{onpick}
			{onclose}
			initial={family.prefill}
			{grouped}
			{livestream}
			onfeed={channels ? (feed) => integrate({ kind: 'feed', feed }) : undefined}
		/>
	</div>
{:else if family && members.length}
	{@const first = members[0]}
	{@render header(FAMILIES[family.key] ?? tileName(first), first.icon, TILE_LOGOS[family.key])}
	<div
		data-family={family.key}
		class="grid min-h-0 content-start gap-0.5 overflow-y-auto overscroll-contain p-1"
	>
		{#each members as member (member.type.type)}
			<ActionRow
				label={member.variant ?? member.name}
				hint={available.includes(member.type.type) ||
				(member.type.type === 'statusphere' && available.includes('status'))
					? `${member.about} · On your account`
					: member.about}
				onclick={() => onpick(member, undefined, family?.prefill)}
			/>
		{/each}
	</div>
{:else if category === 'gallery' || (inMusic && !services.length)}
	{@const menu = inMusic ? music : { name: 'Gallery', icon: Images }}
	{@render header(menu.name, menu.icon, undefined)}
	<div bind:this={field} class="flex min-h-0 flex-1 flex-col">
		{@render browse('content')}
	</div>
{:else}
	{#if inMusic}{@render header(music.name, music.icon, undefined)}{/if}
	<div bind:this={field} class="flex min-h-0 flex-1 flex-col gap-2">
		<Input
			type="search"
			aria-label={inMusic ? 'Song, album or playlist link' : 'Search, or paste a link'}
			aria-controls={text ? resultsId : undefined}
			aria-activedescendant={results[active] ? `${resultsId}-${active}` : undefined}
			placeholder={inMusic ? 'Song, album or playlist link' : 'Search or paste a link'}
			spellcheck={false}
			class="max-md:text-base"
			enterkeyhint="go"
			autocomplete="off"
			autocapitalize="off"
			data-autofocus
			bind:value={query}
			onpaste={(event) => {
				paste.capture(event);
				pasteAddresses(event);
				// Multi-paste dispatches an ordinary input event after replacing newlines.
				if (event.defaultPrevented) uncertainPaste = true;
			}}
			onblur={paste.clear}
			oninput={(event) => {
				active = 0;
				const whole = paste.matches(event);
				uncertainPaste =
					event instanceof InputEvent && event.inputType === 'insertFromPaste' && !whole;
			}}
			onkeydown={(event) => {
				if (event.isComposing) return;
				if (event.key === 'Enter' && results[active]) {
					event.preventDefault();
					void choose(results[active]);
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
		{#if !inMusic}{@render destinationLabel()}{/if}
		{#if sensitive}
			<div id={resultsId} class="grid gap-3 p-3 text-sm">
				<p role="status">
					This link may be private. Anyone can see the full address when you publish.
				</p>
				{#if publicLink}
					{@const link = publicLink}
					<Button type="button" onclick={() => onpick(link, { href: links![0] })}>
						Add as public link
					</Button>
				{:else if links && links.length > 1}
					<p>Add private links separately.</p>
				{/if}
			</div>
		{:else if text}
			<ul
				id={resultsId}
				data-choices
				bind:this={resultsList}
				role="listbox"
				aria-label="Results"
				class="grid min-h-0 flex-1 grid-cols-1 content-start gap-0.5 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))]"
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
							data-choice={result.key}
							onclick={() => choose(result, index)}
						>
							<span class="grid size-[18px] shrink-0 place-items-center" aria-hidden="true">
								<TileMark icon={result.icon} logo={result.logo} size={17} />
							</span><span class="min-w-0 wrap-anywhere">
								{result.name}
							</span><span
								class="text-base-600 dark:text-base-400 ml-auto max-w-[42%] truncate text-xs"
							>
								{result.hint}
							</span>
							{#if index === active}<Icon
									img={CornerDownLeft}
									size={14}
									class="shrink-0 opacity-50 pointer-coarse:hidden"
								/>{/if}
						</button>
					</li>
				{:else}<li class="text-base-500 p-3 text-sm">
						<span role="status">
							{batchError || (links ? 'This address can’t be added here.' : 'No matches here.')}
						</span>
					</li>{/each}
			</ul>
		{:else if locked || inMusic}{@render browse('content')}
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
