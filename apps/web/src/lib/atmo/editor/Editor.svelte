<script lang="ts">
	/**
	 * The `page.atmo` editor (docs/phase-2.md, "The editor's four modes"). What it holds and saves
	 * is the site record and the page's tree (`doc`). A page's kind (`preset`) decides what is shown:
	 * - Bento: the profile and a grid, edited card by card. Every card is a live view over its node
	 *   (`document.svelte.ts`); its settings are written into node fields by its kind (`kinds.ts`).
	 * - Links: the profile and a column of links (`section/LinksSection.svelte`).
	 * - Sections: any stack of sections, each with its own editor (`sections.ts`), plus the
	 *   section list itself: add, remove, move, width (`stack.ts`).
	 * The site settings and the profile are written by `tree.ts`. Nothing else in the tree is
	 * touched: sections and nodes the editor does not know are shown as published and kept.
	 */
	import { toast } from '#lib/components/ui/toast.ts';
	import { checkAndUploadImage, getImage } from '#lib/helpers/images.ts';
	import { createEmptyCard, scrollToItem } from '#lib/helpers/items.ts';
	import { getHideProfileSection, getProfilePosition, getName } from '#lib/helpers/website.ts';
	import { validateLink } from '#lib/helpers/links.ts';
	import { isTyping } from '#lib/helpers/utils.ts';
	import EditableProfile from '#lib/website/edit/EditableProfile.svelte';
	import MadeWithBlento from '#lib/website/view/MadeWithBlento.svelte';
	import type { Item, PronounsRecord, WebsiteData } from '#lib/types.ts';
	import { innerWidth } from 'svelte/reactivity/window';
	import { AllCardDefinitions, CardDefinitionsByType } from '#lib/cards/index.ts';
	import { onMount, tick, untrack, type Component, type Snippet } from 'svelte';
	import type { CardDefinition, CreationModalComponentProps } from '#lib/cards/types.ts';
	import { dev } from '$app/env';
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import {
		setIsCoarse,
		setIsMobile,
		setIsRealMobile,
		setPanelSettings,
		setSelectedCardId,
		setSelectCard,
		setToggleCardSettings
	} from '#lib/website/data/context.ts';
	import ContextProvider from '#lib/website/view/ContextProvider.svelte';
	import Head from '#lib/website/view/Head.svelte';
	import SettingsOverlay from '#lib/website/settings/SettingsOverlay.svelte';
	import SettingsSidebar from '#lib/website/edit/SettingsSidebar.svelte';
	import MobileSelectionBar from '#lib/website/edit/MobileSelectionBar.svelte';
	import StartHere from '#lib/website/edit/StartHere.svelte';
	import { putRecord, user } from '#lib/atproto/index.ts';
	import { launchConfetti } from '@atmo-dev/kit';
	import { browserIO } from '../write/io.ts';
	import { hasUnsent, markStored, saveSite } from '../write/save.ts';
	import { snapshotOf, type EditorSession } from './session.ts';
	import { WriteError } from '../write/tasks.ts';

	import { createImageCard, createVideoCard } from '#lib/website/data/file-processing.ts';
	import CardCommand from '#lib/components/card-command/CardCommand.svelte';
	import ImageViewerProvider from '#lib/components/image-viewer/ImageViewerProvider.svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { shouldMirror, mirrorLayout, fixCollisions, compactItems } from '#lib/layout/index.ts';
	import EditingGridSection from '#lib/sections/GridSection/EditingGridSection.svelte';
	import { addItemToGridSection } from '#lib/sections/GridSection/add-item.ts';
	import { detectPlatform, platformsData } from '#lib/cards/social/BigSocialCard/index.ts';
	import type { AtmoView, Leaf, ViewNode } from '#lib/page/types.ts';
	import type { AnyNode } from '#lib/page/bridge/item.ts';
	import { toUri } from '@atmo-dev/kit/page';
	import Body from '../view/Body.svelte';
	import Section from '../view/Section.svelte';
	import { editedOnOf } from './arrangements.ts';
	import { isOffered } from './cards.ts';
	import { pronounsToWrite } from './pronouns.ts';
	import { NodeCard, PageCards, type CardContext, type Draft } from './document.svelte.ts';
	import { editorFor } from './sections.ts';
	import {
		addSection,
		moveSection,
		prepare,
		newSection,
		pageKind,
		removeSection,
		sectionKind,
		setLabel,
		setWidth,
		widthOf,
		type NewSection,
		type Width
	} from './stack.ts';
	import { setSource } from './lists.ts';
	import { addLink as addToColumn, newLink, lookFor, newLinksColumn, titleFor } from './links.ts';
	import { everyId } from './stack.ts';
	import {
		bentoGrids,
		readSettings,
		sectionsOf,
		writeSettings,
		type EditorDoc,
		type SiteSettings
	} from './tree.ts';
	import TopBar from './ui/TopBar.svelte';
	import LookPanel from './ui/LookPanel.svelte';
	import { closesPanel } from './ui/panel.svelte.ts';
	import { readLook, type Look } from './look.ts';
	import { adoptCss, editorTheme } from '../theme.ts';
	import AddMenu from './ui/AddMenu.svelte';
	import SectionFrame from './ui/SectionFrame.svelte';

	let {
		data: loaded,
		doc: shared,
		pageKey,
		session,
		pages,
		header,
		revision = 0,
		drawn = true,
		saving = $bindable(false),
		pagesOpen = $bindable(false)
	}: {
		data: WebsiteData & {
			atmo: AtmoView;
			editor: EditorDoc;
			editorPds?: string;
			atmoWrite?: boolean;
		};
		/** The site's document, when a site editor (`SiteEditor.svelte`) holds it across pages. */
		doc?: EditorDoc;
		/** The record key of the page to edit; the first page when absent. */
		pageKey?: string;
		/** What outlives this page's editor: the state of the last save, the pronouns. */
		session?: EditorSession;
		/** The page switcher, in the top bar. */
		pages?: Snippet;
		/** Above the page: the site's menu. */
		header?: Snippet;
		/** Raised when the document changed outside this editor (pages, menu). */
		revision?: number;
		/** False: `data.atmo` is not this page as the page draws it (a page added in this session). */
		drawn?: boolean;
		/** True while a save is writing: the site editor keeps its pages panel still meanwhile. */
		saving?: boolean;
		/** The site editor's pages panel: it shares the place beside the page with the others. */
		pagesOpen?: boolean;
	} = $props();

	// The document: plain records, written into by the cards, the sections and `writeSettings`,
	// read by the save. This editor edits one page of it; mount one per page to edit another.
	// svelte-ignore state_referenced_locally
	const doc: EditorDoc = shared ?? structuredClone(loaded.editor);
	const page = doc.pages.find((entry) => entry.rkey === pageKey) ?? doc.pages[0];
	// What is stored already is only written again when it changed.
	// svelte-ignore state_referenced_locally
	if (!shared) markStored(doc);
	// svelte-ignore state_referenced_locally
	const view = loaded.atmo;

	// What the page is edited as: set when the page was made, not changed here.
	const kind = pageKind(page.value);

	// Cards can only live in a grid. A Bento page without one gets one, stored with the next
	// save; a page of another kind (links, sections) is not given a grid it never had.
	prepare(page.value);

	function freeIdOf(base: string) {
		const taken = everyId(sectionsOf(page.value));
		if (!taken.has(base)) return base;
		for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
	}

	const cardContext: CardContext = {
		did: doc.did,
		platformHex: (platform) => platformsData[platform]?.hex,
		detectPlatform,
		known: (type) => type in CardDefinitionsByType
	};
	const pageCards = new PageCards(doc, page, cardContext);
	const opened = pageCards.open();

	// The cards of every editable grid; a new card is a plain `Item` until its node exists. Cards
	// that are not nodes yet (an image still to upload) wait in the session while another page is open.
	// svelte-ignore state_referenced_locally
	let items: Item[] = $state([...opened, ...(session?.pending[page.rkey] ?? [])]);
	$effect(() => {
		if (!session) return;
		const pending = items.filter((item) => !nodeCard(item)?.node);
		if (pending.length) session.pending[page.rkey] = pending;
		else delete session.pending[page.rkey];
	});
	const nodeCard = (item: Item | null) => (item instanceof NodeCard ? item : null);
	/** Unknown content: shown as the renderer shows it, moved and removed only. */
	const isLocked = (item: Item) => nodeCard(item)?.editable === false;
	/** Shown as the published page shows it rather than by its card component. */
	const drawnAsPage = (item: Item) => !!nodeCard(item)?.drawnAsPage;
	// The grids being edited; a grid added in this session joins them.
	let gridSectionIds = $state(bentoGrids(page.value).map((node) => node.id));

	// Identity, colours and the profile section in the shape the shared components edit.
	let settings: SiteSettings = readSettings(doc, page);
	// svelte-ignore state_referenced_locally
	let data: WebsiteData = $state({
		...loaded,
		pronounsRecord: session?.pronounsRecord ?? loaded.pronounsRecord,
		publication: {
			name: settings.name,
			description: settings.description,
			icon: settings.icon as never,
			// As stored: the Domain tab changes it, the save writes it back.
			url: settings.url,
			preferences: {
				accentColor: settings.accent,
				baseColor: settings.base,
				profilePosition: settings.profile === 'top' ? 'top' : 'side',
				hideProfileSection: settings.profile === 'hidden'
			}
		}
	});

	// The site's theme, drawn on the page as the published site draws it (`view/theme.css`), and
	// recomputed on every change of the look. Bumped by `changeLook`.
	let lookRev = $state(0);
	const theme = $derived.by(() => {
		void lookRev;
		return editorTheme(doc.site.value.theme, page.value.theme);
	});
	const look: Look = $derived.by(() => {
		void lookRev;
		return readLook(doc);
	});
	$effect(() => adoptCss(theme.css));
	// The pages, the look and the card settings share the place beside the page: one at a time.
	// Whichever opens last stays; the others close.
	let lookOpen = $state(false);
	$effect(() => {
		if (!lookOpen) return;
		untrack(() => {
			deselect();
			pagesOpen = false;
		});
	});
	$effect(() => {
		if (!cardSettingsOpen) return;
		untrack(() => {
			lookOpen = false;
			pagesOpen = false;
		});
	});
	$effect(() => {
		if (!pagesOpen) return;
		untrack(() => {
			lookOpen = false;
			deselect();
		});
	});

	/** A change of the site's look: written into `site.theme` only, then shown at once. */
	function changeLook(change: (doc: EditorDoc) => void) {
		if (isSaving) return;
		change(doc);
		// The colour settings follow, so `writeSettings` has nothing left to write for them.
		const next = readSettings(doc, page);
		settings = { ...settings, accent: next.accent, base: next.base };
		data.publication.preferences = {
			...data.publication.preferences,
			accentColor: next.accent,
			baseColor: next.base
		};
		lookRev++;
		commit();
		// Cards drawn on a canvas read the colours again.
		window.dispatchEvent(new CustomEvent('theme-changed'));
	}

	function settingsOf(publication: WebsiteData['publication']): SiteSettings {
		const preferences = publication.preferences ?? {};
		const icon = publication.icon as { $type?: string } | undefined;
		return {
			name: publication.name,
			description: publication.description,
			// A picked file is uploaded by the save; until then the stored icon stays.
			icon: icon?.$type === 'blob' ? $state.snapshot(icon) : icon ? settings.icon : undefined,
			accent: preferences.accentColor,
			base: preferences.baseColor,
			url: publication.url,
			profile: preferences.hideProfileSection
				? 'hidden'
				: preferences.profilePosition === 'top'
					? 'top'
					: 'side'
		};
	}

	// Set once the page reacts to input (browser tests wait for it).
	let ready = $state(false);
	onMount(() => (ready = true));

	// Every page of the site: a change on another page is still unsaved here.
	const serialize = () => snapshotOf(doc);
	// Bumped by every edit of a section or the stack: what is shown is read from the tree again.
	let rev = $state(0);
	// svelte-ignore state_referenced_locally
	let saved = session?.saved ?? serialize();
	// svelte-ignore state_referenced_locally
	let savedPronouns = session?.savedPronouns ?? JSON.stringify(loaded.pronounsRecord);
	// svelte-ignore state_referenced_locally
	if (session) {
		session.saved = saved;
		session.savedPronouns = savedPronouns;
	}
	let hasUnsavedChanges = $state(false);
	// Cards the tree cannot hold yet (an image card whose file is still to upload).
	let drafts: Draft[] = [];

	/** Writes the cards' settings and the site settings into the document. */
	function commit() {
		const next = settingsOf(data.publication);
		writeSettings(doc, page, next, settings);
		settings = next;
		const result = pageCards.commit(items);
		drafts = result.drafts;
		// New cards are now views over their nodes.
		if (result.cards !== items) items = result.cards;
		hasUnsavedChanges =
			serialize() !== saved ||
			drafts.length > 0 ||
			JSON.stringify(data.pronounsRecord) !== savedPronouns ||
			(!!data.publication.icon && (data.publication.icon as { $type?: string }).$type !== 'blob');
	}

	// Every change to a card or a setting goes into the tree at once.
	$effect(() => {
		JSON.stringify(items);
		JSON.stringify(data.publication);
		JSON.stringify(data.pronounsRecord);
		void revision;
		untrack(commit);
		if (session) session.pronounsRecord = $state.snapshot(data.pronounsRecord) as PronounsRecord;
	});

	/** A section wrote into its node (or the stack changed). */
	function sectionChanged() {
		rev++;
		commit();
	}

	/** A blob the image CDN does not serve (SVG) is shown straight from the owner's PDS. */
	function bodyOf(leaf: Leaf): Leaf['body'] {
		const body = leaf.body;
		if (body.kind !== 'image' || body.src.includes(':')) return body;
		const src = loaded.editorPds
			? `${loaded.editorPds}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(doc.did)}&cid=${encodeURIComponent(body.src)}`
			: '';
		return { ...body, src };
	}

	const ogImageUrl = $derived.by(() => {
		const v = data.updatedAt ? `?v=${data.updatedAt}` : '';
		return `${PUBLIC_DOMAIN}/${data.did}/og-new.png${v}`;
	});

	// Cards as the page draws them, with what the page reads for them (a feed's name, a list's
	// entries, a document): shown for the cards the editor does not draw with a card component.
	const viewLeaves = new Map<string, Leaf>(
		view.sections
			.flatMap((node) => (node.type === 'grid' ? node.children : []))
			.map((leaf) => [leaf.id, leaf])
	);

	// Top-level nodes that are neither the profile nor an editable grid, as the renderer draws them.
	const readonlySections = new Map<string, ViewNode>(
		view.sections.filter((node) => node.type !== 'profile').map((node) => [node.id, node])
	);
	// Leaves inside sections, as the page drew them (links the links editor does not know). Read
	// once, never changed: a plain Map.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const viewNodes = new Map<string, Leaf>();
	const collect = (nodes: ViewNode[]) => {
		for (const node of nodes) {
			if (node.type === 'leaf') viewNodes.set(node.id, node);
			else if (node.type !== 'profile') collect(node.children);
		}
	};
	collect(view.sections);

	const FIRST_SECTIONS = [
		{ kind: 'text', label: 'Text' },
		{ kind: 'links', label: 'Links' },
		{ kind: 'grid', label: 'Card grid' },
		{ kind: 'list', label: 'Posts' }
	] as const;

	const NAMES: Record<string, string> = {
		grid: 'Cards',
		links: 'Links',
		text: 'Text',
		list: 'List',
		profile: 'Profile',
		other: 'Section'
	};

	// The page's sections, in order, with what draws each one.
	const sections = $derived.by(() => {
		void rev;
		return sectionsOf(page.value).map((node) => {
			const kind = sectionKind(node);
			const grid = gridSectionIds.includes(node.id);
			return {
				id: node.id,
				node,
				kind,
				name: NAMES[grid ? 'grid' : kind],
				grid,
				editor: grid ? undefined : editorFor(node),
				readonly:
					!grid && !editorFor(node) && kind !== 'profile'
						? readonlySections.get(node.id)
						: undefined,
				// Not drawn yet (a page added in this session): a placeholder until it is saved.
				placeholder:
					!drawn &&
					!grid &&
					!editorFor(node) &&
					kind !== 'profile' &&
					!readonlySections.has(node.id),
				label: typeof node.label === 'string' ? node.label : undefined,
				list: !!node.generatedChildren
			};
		});
	});
	/** Shown in the stack: the profile is drawn above, the rest in order. */
	const shown = $derived(
		sections.filter(
			(section) =>
				section.kind !== 'profile' &&
				(section.grid || section.editor || section.readonly || section.placeholder)
		)
	);
	// New links and pasted ones go to the links column used last.
	let activeLinks: string | undefined = $state(
		sectionsOf(page.value).find((node) => sectionKind(node) === 'links')?.id
	);
	let activeSection: string | undefined = $state();

	let gridRefs = new SvelteMap<string, HTMLDivElement>();

	let showingMobileView = $state(false);
	let isRealMobile = $derived((innerWidth.current ?? 1000) < 1024);
	let isMobile = $derived(showingMobileView || isRealMobile);

	setIsMobile(() => isMobile);
	setPanelSettings(true);
	setIsRealMobile(() => isRealMobile);

	// Which arrangement leads, per grid, read from the layout itself (arrangements.ts).
	// svelte-ignore state_referenced_locally
	const editedOn: Record<string, number> = Object.fromEntries(
		gridSectionIds.map((id) => [id, editedOnOf(opened.filter((item) => item.sectionId === id))])
	);

	function onLayoutChanged(sectionId?: string) {
		for (const id of sectionId ? [sectionId] : gridSectionIds) {
			// Set the bit for the current layout: desktop=1, mobile=2
			const bits = (editedOn[id] ?? 0) | (isMobile ? 2 : 1);
			editedOn[id] = bits;
			if (shouldMirror(bits, undefined, isMobile)) {
				mirrorLayout(
					items.filter((item) => item.sectionId === id),
					isMobile
				);
			}
		}
	}

	const isCoarse = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
	setIsCoarse(() => isCoarse);

	let selectedCardId: string | null = $state(null);
	let selectedCard = $derived(
		selectedCardId ? (items.find((i) => i.id === selectedCardId) ?? null) : null
	);

	// New cards go to the grid section that was used last (most pages have exactly one).
	// svelte-ignore state_referenced_locally
	let activeSectionId = $state(gridSectionIds[0]);
	const canAddCards = $derived(gridSectionIds.length > 0);

	setSelectedCardId(() => selectedCardId);
	// One click: the card is selected and, on a wide screen, its settings open. A phone shows the
	// selection bar first, so the card can be dragged.
	setSelectCard((id: string | null) => {
		selectedCardId = id;
		const card = id ? items.find((item) => item.id === id) : undefined;
		if (card && !isRealMobile && !isLocked(card)) cardSettingsOpen = true;
	});

	let cardSettingsOpen = $state(false);

	// If the selected card is removed (e.g. deleted), drop the selection and close the sidebar.
	$effect(() => {
		if (selectedCardId && !items.find((i) => i.id === selectedCardId)) {
			selectedCardId = null;
			cardSettingsOpen = false;
		}
	});

	setToggleCardSettings((id: string) => {
		// A read-only card has no settings; it can be selected, moved and removed.
		const card = items.find((item) => item.id === id);
		if (card && isLocked(card)) {
			selectedCardId = id;
			cardSettingsOpen = false;
		} else if (selectedCardId === id) {
			cardSettingsOpen = !cardSettingsOpen;
		} else {
			selectedCardId = id;
			cardSettingsOpen = true;
		}
	});

	// On a phone the settings are a sheet over the lower part of the screen: bring the card
	// being edited into the part that stays visible.
	$effect(() => {
		if (!cardSettingsOpen || !selectedCardId || !isRealMobile) return;
		const id = selectedCardId;
		tick().then(() => {
			const rect = document.getElementById(id)?.getBoundingClientRect();
			if (rect) window.scrollTo({ top: window.scrollY + rect.top - 68, behavior: 'smooth' });
		});
	});

	// Close the sidebar entirely and clear any selection.
	function deselect() {
		selectedCardId = null;
		cardSettingsOpen = false;
	}

	function resizeSelectedCard(w: number, h: number) {
		const card = selectedCard;
		if (!card) return;
		if (isMobile) {
			card.mobileW = w;
			card.mobileH = h;
		} else {
			card.w = w;
			card.h = h;
		}
		fixCollisions(
			items.filter((i) => i.sectionId === card.sectionId),
			card,
			isMobile
		);
		onLayoutChanged(card.sectionId);
	}

	function deleteSelectedCard() {
		const card = selectedCard;
		if (!card) return;
		// Where every card of its grid was (cards are views over nodes: copied field by field).
		const before = items
			.filter((it) => it.sectionId === card.sectionId)
			.map(({ id, x, y, mobileX, mobileY }) => ({ id, x, y, mobileX, mobileY }));
		// What the save still has to do for it (an upload): back with the card on undo.
		const tasks = doc.todo.filter((task) => task.page === page.key && task.node === card.id);
		// Its place among the grid's nodes, so Undo puts the node back where it was in the record.
		const gridOf = () => sectionsOf(page.value).find((node) => node.id === card.sectionId);
		const at = (gridOf()?.children ?? []).findIndex((node) => node.id === card.id);
		items = items.filter((it) => it !== card);
		const rest = items.filter((it) => it.sectionId === card.sectionId);
		compactItems(rest, false);
		compactItems(rest, true);
		deselect();
		onLayoutChanged(card.sectionId);
		toast('Card deleted', {
			id: 'card-deleted',
			action: {
				label: 'Undo',
				onClick: () => {
					if (isSaving) return;
					if (!gridOf()) {
						toast('Its section was removed: undo that first.', { id: 'card-deleted' });
						return;
					}
					// The card and every card of its grid where they were.
					const cells = new Map(before.map((cell) => [cell.id, cell]));
					for (const item of items) {
						const cell = cells.get(item.id);
						if (!cell) continue;
						item.x = cell.x;
						item.y = cell.y;
						item.mobileX = cell.mobileX;
						item.mobileY = cell.mobileY;
					}
					items = [...items, card];
					const have = new Set(doc.todo.map((task) => JSON.stringify(task)));
					doc.todo.push(...tasks.filter((task) => !have.has(JSON.stringify(task))));
					onLayoutChanged(card.sectionId);
					// Into the tree now, then back to its old index among the grid's nodes.
					commit();
					const grid = gridOf();
					const children = grid?.children ?? [];
					const now = children.findIndex((node) => node.id === card.id);
					if (grid && at >= 0 && now >= 0 && now !== at) {
						const [restored] = children.splice(now, 1);
						children.splice(Math.min(at, children.length), 0, restored);
						commit();
					}
				}
			}
		});
	}

	let gridContainer = $derived(activeSectionId ? gridRefs.get(activeSectionId) : undefined);

	function requestAddCard() {
		cardGrid();
		showCardCommand = true;
	}

	/** A page without a Bento grid gets one with its first card. */
	function cardGrid() {
		if (!gridSectionIds.length) addGrid();
	}

	function newCard(type: string = 'link', cardData?: any) {
		selectedCardId = null;

		let item = createEmptyCard(page.key, activeSectionId);
		item.cardType = type;
		item.cardData = cardData ?? {};

		const cardDef = CardDefinitionsByType[type];
		cardDef?.createNew?.(item);

		newItem.item = item;

		if (cardDef?.creationModalComponent) {
			newItem.modal = cardDef.creationModalComponent;
		} else {
			saveNewItem();
		}
	}

	function cleanupDialogArtifacts() {
		// bits-ui's body scroll lock and portal may not clean up fully when the
		// modal is unmounted instead of closed via the open prop.
		const restore = () => {
			document.body.style.removeProperty('overflow');
			document.body.style.removeProperty('pointer-events');
			document.body.style.removeProperty('padding-right');
			document.body.style.removeProperty('margin-right');
			// Remove any orphaned dialog overlay/content elements left by the portal
			for (const el of document.querySelectorAll('[data-dialog-overlay], [data-dialog-content]')) {
				el.remove();
			}
		};
		// Run immediately and again after bits-ui's 24ms scheduled cleanup
		restore();
		setTimeout(restore, 50);
	}

	function addItem(item: Item) {
		item.sectionId ??= activeSectionId;
		const ref = item.sectionId ? gridRefs.get(item.sectionId) : gridContainer;
		items = addItemToGridSection(item, items, { gridRef: ref, isMobile });
		onLayoutChanged(item.sectionId);
		return ref;
	}

	async function createFileCards(files: File[]): Promise<Item[]> {
		const cards: Item[] = [];
		for (const file of files) {
			if (file.type.startsWith('video/')) {
				cards.push(createVideoCard(file, page.key));
			} else {
				cards.push(await createImageCard(file, page.key));
			}
		}
		return cards;
	}

	async function saveNewItem() {
		if (!newItem.item) return;
		const item = newItem.item;
		// Only a creation dialog leaves anything to clean up. Without one (a pasted link) the
		// clean-up would remove whatever dialog is open by then, such as the save dialog.
		const fromDialog = !!newItem.modal;
		const ref = addItem(item);

		newItem = {};
		// Select the new card: its controls show, and a text card can be typed into at once.
		selectedCardId = item.id;

		await tick();
		if (fromDialog) cleanupDialogArtifacts();

		scrollToItem(item, isMobile, ref);
	}

	let isSaving = $state(false);
	$effect(() => {
		saving = isSaving;
	});
	// Stored as page.atmo: the top bar links to the published page once nothing is unsaved.
	let stored = $state(doc.migrated);
	// svelte-ignore state_referenced_locally
	const liveUrl =
		(loaded as { canonicalUrl?: string }).canonicalUrl ??
		`/p/${data.handle && data.handle !== 'handle.invalid' ? data.handle : data.did}`;

	let newItem: { modal?: Component<CreationModalComponentProps>; item?: Item } = $state({});

	/** After a save the cards are read back from the tree: what shows is what was stored. */
	function reopen(keep: Item[]) {
		items = [...pageCards.open(), ...keep];
	}

	async function save() {
		// The write path is a separate switch (PUBLIC_ATMO_WRITE); without it nothing is stored.
		if (!loaded.atmoWrite) {
			toast.error('Saving is not turned on for this editor yet.');
			return;
		}
		if (isSaving) return;
		isSaving = true;
		const first = !doc.migrated;

		try {
			// Files picked in this session become blobs first, so the tree can hold them.
			if (data.publication?.icon) {
				await checkAndUploadImage(data.publication, 'icon');
				data = { ...data };
			}
			for (let index = 0; index < items.length; index++) {
				const upload = CardDefinitionsByType[items[index].cardType]?.upload;
				if (upload && !isLocked(items[index])) items[index] = await upload(items[index]);
			}
			commit();
			// Cards that still cannot be stored (unfinished ones) stay in the editor, unsaved.
			const unfinished = drafts;
			// What this save sends. Anything changed after this point stays unsaved.
			const sending = serialize();
			const sendingPronouns = JSON.stringify(data.pronounsRecord);

			const result = await saveSite(doc, browserIO());

			// Only when it changed: the record is shared with other apps, and its updatedAt says when.
			const pronouns = pronounsToWrite(
				$state.snapshot(data.pronounsRecord) as PronounsRecord | undefined,
				savedPronouns,
				new Date().toISOString()
			);
			if (pronouns) {
				await putRecord({
					collection: 'app.nearhorizon.actor.pronouns',
					rkey: 'self',
					record: pronouns
				});
			}

			// Saved is what was sent. An edit made while it was writing (a record that differs from
			// what went out, a task added meanwhile) keeps the page unsaved.
			saved = hasUnsent(doc) || doc.todo.length ? sending : serialize();
			savedPronouns = sendingPronouns;
			if (session) {
				session.saved = saved;
				session.savedPronouns = savedPronouns;
			}
			reopen(
				items.filter(
					(item) => !nodeCard(item)?.node && unfinished.some((draft) => draft.id === item.id)
				)
			);
			commit();
			stored = true;
			// The first save publishes the page: said once, with its address.
			if (first) {
				launchConfetti();
				toast.success('Your page is live', {
					action: { label: 'Open', onClick: () => window.open(liveUrl, '_blank', 'noopener') }
				});
			}

			const notes = [
				...result.skipped.map((entry) => entry.reason),
				...unfinished.map((draft) => draft.message)
			];
			if (notes.length) {
				toast(
					`Saved. ${notes.length} ${notes.length === 1 ? 'card was' : 'cards were'} simplified or left out: ${[...new Set(notes)].join('; ')}.`
				);
			}
			// Only the owner can request bounded regeneration of the preview image.
			fetch(`/${data.did}/og-new.png`, { method: 'POST' }).catch(() => {});
		} catch (error) {
			console.error(error);
			const detail = error instanceof WriteError ? error.details[0] : undefined;
			const message =
				error instanceof Error
					? `${error.message}${detail ? ` (${detail})` : ''}`
					: 'Error saving page!';
			if (error instanceof WriteError && error.kind === 'conflict') {
				// Nothing was written; the way on is to load what is stored now.
				toast.error(message, {
					id: 'save-conflict',
					duration: Infinity,
					action: { label: 'Reload', onClick: reloadStored }
				});
			} else {
				toast.error(message, { id: 'save-error' });
			}
		} finally {
			isSaving = false;
		}
	}

	/** After a conflict: load the stored page, without asking to keep the edits that were refused. */
	function reloadStored() {
		hasUnsavedChanges = false;
		location.reload();
	}

	function addLink(url: string, specificCardDef?: CardDefinition) {
		let link = validateLink(url);
		if (!link) {
			toast.error('invalid link');
			return;
		}
		let item = createEmptyCard(page.key, activeSectionId);

		if (specificCardDef?.onUrlHandler?.(link, item)) {
			item.cardType = specificCardDef.type;
			newItem.item = item;
			saveNewItem();
			toast(specificCardDef.name + ' added!');
			return;
		}

		for (const cardDef of AllCardDefinitions.filter((def) => isOffered(def.type)).toSorted(
			(a, b) => (b.urlHandlerPriority ?? 0) - (a.urlHandlerPriority ?? 0)
		)) {
			if (cardDef.onUrlHandler?.(link, item)) {
				item.cardType = cardDef.type;

				newItem.item = item;
				saveNewItem();
				toast(cardDef.name + ' added!');
				break;
			}
		}
	}

	async function handleFileInputChange(event: Event) {
		const target = event.target as HTMLInputElement;
		if (!target.files || target.files.length < 1) return;

		const cards = await createFileCards(Array.from(target.files));
		for (const card of cards) {
			card.sectionId = activeSectionId;
			addItem(card);
		}

		target.value = '';
	}

	let showCardCommand = $state(false);

	function addCardOfType(cardDef: CardDefinition) {
		if (cardDef.type === 'image' || cardDef.type === 'video') {
			const input = document.getElementById('file-input') as HTMLInputElement;
			if (input) {
				input.click();
				return;
			}
		}
		newCard(cardDef.type);
	}

	// --- The page's sections ------------------------------------------------------------------

	/** The column new links go to; on a Links page without one, a new one after the profile. */
	function linksColumn(): AnyNode | undefined {
		const nodes = sectionsOf(page.value);
		const column =
			nodes.find((node) => node.id === activeLinks && sectionKind(node) === 'links') ??
			nodes.find((node) => sectionKind(node) === 'links');
		if (column || kind !== 'links') return column;
		const created = newLinksColumn(freeIdOf('links'));
		const profile = nodes.findIndex((node) => sectionKind(node) === 'profile');
		addSection(page.value, created, profile + 1);
		activeLinks = created.id;
		return created;
	}

	function addGrid(at?: number) {
		const grid = newSection(page.value, 'grid');
		addSection(page.value, grid, at);
		gridSectionIds = [...gridSectionIds, grid.id];
		editedOn[grid.id] = 0;
		activeSectionId = grid.id;
		return grid;
	}

	async function addNewSection(type: NewSection) {
		let id: string;
		if (type === 'grid') {
			id = addGrid().id;
		} else {
			const node = newSection(page.value, type);
			if (type === 'list') setSource(node, 'posts', { did: doc.did });
			addSection(page.value, node);
			id = node.id;
			if (type === 'links') activeLinks = id;
		}
		activeSection = id;
		sectionChanged();
		await tick();
		const element = document.getElementById(id);
		element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
		element?.querySelector<HTMLElement>('[contenteditable], input, textarea')?.focus();
	}

	function moveStack(id: string, by: number) {
		// The profile is drawn above the stack: moves skip it.
		const order = sectionsOf(page.value);
		const visible = order.filter((node) => sectionKind(node) !== 'profile');
		const at = visible.findIndex((node) => node.id === id);
		const target = visible[at + by];
		if (!target) return;
		moveSection(page.value, id, { index: order.indexOf(target) });
		activeSection = id;
		sectionChanged();
	}

	function setStackWidth(id: string, width: Width) {
		const node = sectionsOf(page.value).find((entry) => entry.id === id);
		if (!node) return;
		setWidth(node, width);
		sectionChanged();
	}

	function removeStack(id: string) {
		const at = sectionsOf(page.value).findIndex((entry) => entry.id === id);
		const node = removeSection(page.value, id);
		if (!node) return;
		if (gridSectionIds.includes(id)) {
			items = items.filter((item) => item.sectionId !== id);
			gridSectionIds = gridSectionIds.filter((entry) => entry !== id);
			if (activeSectionId === id) activeSectionId = gridSectionIds[0];
		}
		if (activeLinks === id) {
			activeLinks = sectionsOf(page.value).find((entry) => sectionKind(entry) === 'links')?.id;
		}
		sectionChanged();
		toast('Section removed', {
			id: 'section-removed',
			action: {
				label: 'Undo',
				onClick: () => {
					if (isSaving) return;
					addSection(page.value, node, Math.min(at, sectionsOf(page.value).length));
					if (sectionKind(node) === 'grid') {
						gridSectionIds = [...gridSectionIds, node.id];
						reopen(items.filter((item) => !nodeCard(item)?.node));
					}
					sectionChanged();
				}
			}
		});
	}

	/** A pasted link on a Links page, or with a links column in use: a new link there. */
	function pasteLink(url: string): boolean {
		if (!validateLink(url) || !toUri(url)) return false;
		const column = linksColumn();
		if (!column) return false;
		const taken = everyId(sectionsOf(page.value));
		const look = lookFor(validateLink(url) ?? url, detectPlatform);
		const node = newLink(
			column,
			url,
			look,
			{ taken, detectPlatform },
			look === 'icon' ? undefined : titleFor(validateLink(url) ?? url)
		);
		if (!node) return false;
		addToColumn(column, node, taken);
		sectionChanged();
		toast('Link added');
		return true;
	}

	// A first page in one click: a link to the person's Bluesky profile and their latest post.
	function addStarterCards() {
		const actor = data.handle && data.handle !== 'handle.invalid' ? data.handle : data.did;
		const social = createEmptyCard(page.key, activeSectionId);
		const socialDef = CardDefinitionsByType['bigsocial'];
		socialDef?.createNew?.(social);
		if (socialDef?.onUrlHandler?.(`https://bsky.app/profile/${actor}`, social)) {
			social.cardType = socialDef.type;
			addItem(social);
		}

		const post = createEmptyCard(page.key, activeSectionId);
		post.cardType = 'latestPost';
		CardDefinitionsByType['latestPost']?.createNew?.(post);
		addItem(post);
	}
</script>

<svelte:window
	onbeforeunload={(e) => {
		if (hasUnsavedChanges) {
			e.preventDefault();
			return '';
		}
	}}
/>

<svelte:body
	onkeydown={(e) => {
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
			e.preventDefault();
			if (hasUnsavedChanges) void save();
			return;
		}
		// Nothing else changes while a save is writing: it would be lost or half-written.
		if (isSaving) return;
		if (selectedCardId && closesPanel(e)) deselect();
		// The selected card, when nothing else has focus (not while typing, not in its settings).
		const focus = document.activeElement;
		const onCard =
			!focus ||
			focus === document.body ||
			(!!selectedCardId && !!document.getElementById(selectedCardId)?.contains(focus));
		if ((e.key === 'Delete' || e.key === 'Backspace') && selectedCard && onCard && !isTyping()) {
			e.preventDefault();
			deleteSelectedCard();
		}
	}}
	onpaste={(event) => {
		if (isSaving) return;
		// A focused choice (the page kind, a look) is not typing.
		const active = document.activeElement;
		const choice = active instanceof HTMLInputElement && /^(radio|checkbox)$/.test(active.type);
		if (isTyping() && !choice) return;

		const text = event.clipboardData?.getData('text/plain');
		const link = validateLink(text, false);
		if (!link) return;

		// A links page, or a links section in use: the link joins the column.
		if ((kind === 'links' || activeSection === activeLinks) && pasteLink(link)) return;
		if (kind !== 'links') {
			cardGrid();
			addLink(link);
		}
	}}
></svelte:body>

<Head
	favicon={getImage(data.publication, data.did, 'icon') || data.profile.avatar}
	title={getName(data)}
	image={ogImageUrl}
	palette={false}
/>

{#snippet readonlyCard(item: Item)}
	{@const leaf = viewLeaves.get(item.id) ?? nodeCard(item)?.leaf}
	{#if leaf}
		<!-- What the page read for it (a feed's name), with the cell, colour and caption edited here. -->
		<Body
			leaf={{
				...leaf,
				item: {
					...leaf.item,
					...$state.snapshot(item),
					cardType: leaf.item.cardType,
					cardData: { ...leaf.item.cardData, label: item.cardData.label }
				},
				body: bodyOf(leaf)
			} as Leaf}
		/>
	{/if}
{/snippet}

{#snippet startHere()}
	<StartHere onadd={addCardOfType} onmore={requestAddCard} onstarter={addStarterCards} />
{/snippet}

<TopBar
	{data}
	bind:showingMobileView
	{isSaving}
	{hasUnsavedChanges}
	{save}
	{pages}
	liveUrl={stored ? liveUrl : undefined}
	bind:lookOpen
/>

<!-- No layout mode in page.atmo. The Domain tab offers the free address only; it is stored as the
     site's canonicalUrl with the next save. -->
<!-- While a save is writing, nothing can be edited: what changes meanwhile would not be sent. -->
<div inert={isSaving} aria-busy={isSaving} class="contents">
	<SettingsOverlay bind:data hide={['layout']} atmo={loaded.atmoWrite} atmoEditor />

	<LookPanel
		open={lookOpen}
		{look}
		site={doc.site.value.theme}
		avatar={getImage(data.publication, data.did, 'icon') || data.profile.avatar}
		name={getName(data) || data.handle}
		onchange={changeLook}
		onclose={() => (lookOpen = false)}
	/>

	<ContextProvider {data} isEditing={true}>
		<ImageViewerProvider />
		<CardCommand
			bind:open={showCardCommand}
			onselect={addCardOfType}
			filter={(cardDef) => isOffered(cardDef.type)}
			onlink={(url, cardDef) => {
				addLink(url, cardDef);
			}}
		/>

		{#if showingMobileView}
			<div
				class="bg-base-200 dark:bg-base-950 pointer-events-none fixed inset-0 -z-10 h-full w-full"
			></div>
		{/if}

		{#if newItem.modal && newItem.item}
			<newItem.modal
				oncreate={() => {
					saveNewItem();
				}}
				bind:item={newItem.item}
				oncancel={async () => {
					newItem = {};
					await tick();
					cleanupDialogArtifacts();
				}}
			/>
		{/if}

		<SettingsSidebar
			open={cardSettingsOpen && !!selectedCard && !isLocked(selectedCard)}
			item={selectedCard}
			definition={nodeCard(selectedCard)?.kind.panel}
			{isMobile}
			onResize={resizeSelectedCard}
			ondelete={deleteSelectedCard}
			onclose={deselect}
		/>

		<MobileSelectionBar
			{data}
			visible={isRealMobile && selectedCard !== null && !cardSettingsOpen}
			onopensettings={() => (cardSettingsOpen = true)}
			ondelete={deleteSelectedCard}
			ondeselect={deselect}
		/>

		<!-- The page in the site's theme: its variables and `view/theme.css` apply inside. -->
		<div
			data-atmo-editor={doc.migrated ? 'stored' : 'converted'}
			data-atmo-site="editor"
			{...theme.attributes}
			data-ready={ready || undefined}
			style:color-scheme={theme.scheme}
			class={[
				'group/wrapper @container/wrapper relative w-full overflow-x-hidden pt-14',
				theme.scheme,
				showingMobileView
					? 'my-4 min-h-[calc(100dvh-2em)] overflow-hidden rounded-2xl lg:mx-auto lg:w-90'
					: 'min-h-dvh'
			]}
		>
			{@render header?.()}
			{#if !getHideProfileSection(data)}
				<EditableProfile bind:data />
			{:else}
				{@const profilePos = getProfilePosition(data)}
				<!-- Top reveal: shown on small screens, or when profile position is "top" -->
				<button
					type="button"
					aria-label="Show profile"
					title="Show profile"
					onclick={() => {
						data.publication.preferences ??= {};
						data.publication.preferences.hideProfileSection = false;
						data = { ...data };
					}}
					class={[
						'group absolute left-1/2 z-30 -translate-x-1/2 cursor-pointer',
						showingMobileView ? 'top-8' : 'top-12',
						'bg-base-200/90 dark:bg-base-800/90 border-base-300 dark:border-base-700 backdrop-blur',
						'text-base-600 dark:text-base-300 hover:text-base-900 dark:hover:text-base-50',
						'flex items-center gap-1.5 rounded-b-xl border border-t-0 px-3 py-1.5 shadow-sm',
						'pointer-coarse:gap-2 pointer-coarse:px-5 pointer-coarse:py-2.5',
						'transition-transform duration-200',
						'pointer-fine:-translate-y-1/3 pointer-fine:hover:translate-y-0',
						profilePos === 'side' ? '@5xl/wrapper:hidden' : ''
					]}
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="2"
						stroke="currentColor"
						class="size-4 pointer-coarse:size-5"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
						></path>
					</svg>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="2.5"
						stroke="currentColor"
						class="size-3.5 pointer-coarse:size-4"
					>
						<path stroke-linecap="round" stroke-linejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5"
						></path>
					</svg>
				</button>

				{#if profilePos === 'side'}
					<!-- Side reveal: only on large screens with side profile -->
					<button
						type="button"
						aria-label="Show profile"
						title="Show profile"
						onclick={() => {
							data.publication.preferences ??= {};
							data.publication.preferences.hideProfileSection = false;
							data = { ...data };
						}}
						class={[
							'group fixed top-32 left-0 z-30 hidden cursor-pointer',
							'bg-base-200/90 dark:bg-base-800/90 border-base-300 dark:border-base-700 backdrop-blur',
							'text-base-600 dark:text-base-300 hover:text-base-900 dark:hover:text-base-50',
							'flex-col items-center gap-1.5 rounded-r-xl border border-l-0 px-1.5 py-3 shadow-sm',
							'transition-transform duration-200 @5xl/wrapper:flex',
							'pointer-fine:-translate-x-1/3 pointer-fine:hover:translate-x-0'
						]}
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							fill="none"
							viewBox="0 0 24 24"
							stroke-width="2"
							stroke="currentColor"
							class="size-4"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
							></path>
						</svg>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							fill="none"
							viewBox="0 0 24 24"
							stroke-width="2.5"
							stroke="currentColor"
							class="size-3.5"
						>
							<path stroke-linecap="round" stroke-linejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5"
							></path>
						</svg>
					</button>
				{/if}
			{/if}

			<div
				class={[
					'pointer-events-none relative mx-auto max-w-lg',
					(!getHideProfileSection(data) && getProfilePosition(data) === 'side') ||
					cardSettingsOpen ||
					lookOpen
						? '@5xl/wrapper:grid @5xl/wrapper:max-w-7xl @5xl/wrapper:grid-cols-4'
						: '@5xl/wrapper:max-w-4xl'
				]}
			>
				<div class="pointer-events-none"></div>
				<div class="@5xl/wrapper:col-start-2 @5xl/wrapper:-col-end-1">
					{#each shown as section, index (section.id)}
						{#snippet body()}
							{#if section.grid}
								<EditingGridSection
									section={{
										id: section.id,
										sectionType: 'grid',
										page: page.key,
										index: 0,
										sectionData: {}
									}}
									bind:items
									{isMobile}
									{selectedCardId}
									{isCoarse}
									onrefchange={(el) => {
										if (el) gridRefs.set(section.id, el);
										else gridRefs.delete(section.id);
									}}
									onlayoutchange={() => onLayoutChanged(section.id)}
									ondeselect={deselect}
									onrequestaddcard={() => {
										activeSectionId = section.id;
										requestAddCard();
									}}
									oncreatefilecards={createFileCards}
									onactivate={() => {
										activeSectionId = section.id;
										activeSection = section.id;
									}}
									empty={items.length === 0 && kind === 'bento' ? startHere : undefined}
									isReadonly={(item) => isLocked(item) || drawnAsPage(item)}
									{readonlyCard}
								/>
							{:else if section.editor}
								<div
									class={[
										'pointer-events-auto px-4 pt-6 pb-8 lg:px-10',
										widthOf(section.node) === 'narrow' && 'mx-auto w-full max-w-xl'
									]}
								>
									{#if section.kind !== 'text' && (kind === 'sections' || section.node.label)}
										<input
											class="section-heading text-base-900 dark:text-base-50 placeholder:text-base-400/70 mb-3 w-full border-0 bg-transparent px-2 text-lg font-semibold outline-none focus:ring-0"
											placeholder="Heading"
											aria-label="{section.name} heading"
											value={(section.node.label as string | undefined) ?? ''}
											oninput={(event) => {
												setLabel(section.node, event.currentTarget.value);
												commit();
											}}
										/>
									{/if}
									<section.editor.component
										node={section.node}
										{doc}
										{page}
										view={readonlySections.get(section.id)}
										leafOf={(id) => viewNodes.get(id)}
										onchange={commit}
										onactivate={() => {
											activeSection = section.id;
											if (section.kind === 'links') activeLinks = section.id;
										}}
									/>
								</div>
							{:else if section.readonly}
								<!-- Sections this editor does not edit are shown as published and kept as stored. -->
								<div inert data-atmo-readonly={section.id}>
									<Section
										node={section.readonly as Exclude<ViewNode, { type: 'profile' }>}
										{isMobile}
									/>
								</div>
							{:else if section.placeholder}
								<div
									data-atmo-readonly={section.id}
									class="border-base-300 dark:border-base-700 text-base-500 dark:text-base-400 mx-4 my-6 rounded-2xl border border-dashed px-6 py-10 text-center text-sm lg:mx-10"
								>
									{section.label ?? (section.list ? 'Your posts' : 'Section')}
									<span class="block text-xs">Shown on the published page</span>
								</div>
							{/if}
						{/snippet}
						{#if kind === 'sections'}
							<SectionFrame
								name={section.name}
								{index}
								count={shown.length}
								width={section.grid ? undefined : widthOf(section.node)}
								active={activeSection === section.id}
								onmove={(by) => moveStack(section.id, by)}
								onwidth={(width) => setStackWidth(section.id, width)}
								onremove={() => removeStack(section.id)}
							>
								{@render body()}
							</SectionFrame>
						{:else}
							{@render body()}
						{/if}
					{/each}
					{#if kind === 'links' && !shown.some((section) => section.kind === 'links')}
						<form
							class="pointer-events-auto mx-auto flex w-full max-w-xl items-center gap-2 px-4 py-8 lg:px-10"
							onsubmit={(event) => {
								event.preventDefault();
								const input = event.currentTarget.elements.namedItem('link') as HTMLInputElement;
								if (pasteLink(input.value)) input.value = '';
								else toast.error('That is not a link this page can show.');
							}}
						>
							<input
								name="link"
								class="field flex-1"
								placeholder="Paste your first link"
								aria-label="Add a link"
								autocomplete="off"
							/>
							<button
								type="submit"
								aria-label="Add link"
								class="bg-base-900 dark:bg-base-50 text-base-50 dark:text-base-900 rounded-xl px-3 py-2 text-sm font-medium"
							>
								Add
							</button>
						</form>
					{/if}
					{#if kind === 'sections' && shown.length === 0}
						<!-- An empty page: its first section in one click. -->
						<div class="pointer-events-auto mx-auto flex max-w-md flex-col items-center px-4 py-12">
							<p class="font-hand text-base-900 dark:text-base-100 mb-4 text-xl font-bold">
								Start with
							</p>
							<div class="flex flex-wrap justify-center gap-2">
								{#each FIRST_SECTIONS as entry (entry.kind)}
									<button
										type="button"
										class="border-base-200 dark:border-base-800 hover:border-accent-500 dark:hover:border-accent-400 text-base-800 dark:text-base-100 rounded-xl border px-4 py-2 text-sm font-medium transition-colors"
										onclick={() => addNewSection(entry.kind)}
									>
										{entry.label}
									</button>
								{/each}
							</div>
						</div>
					{/if}
					<!-- Room to scroll the last cards above the add button, or above the settings sheet. -->
					<!-- At the end of the page, as the published page has it. -->
					<MadeWithBlento class="pointer-events-auto block pt-4 text-center" />
					<div class={['h-20', cardSettingsOpen && 'max-lg:h-[65dvh]']}></div>
				</div>
			</div>
		</div>

		<input
			type="file"
			accept="image/*,video/*"
			onchange={handleFileInputChange}
			class="hidden"
			id="file-input"
			multiple
		/>

		{#if dev || (user.isLoggedIn && user.profile?.did === data.did)}
			{#if kind === 'sections'}
				<AddMenu
					class={(cardSettingsOpen || selectedCard) && 'max-lg:hidden'}
					oncard={canAddCards ? requestAddCard : undefined}
					onsection={addNewSection}
				/>
			{:else if kind === 'bento'}
				<button
					type="button"
					onclick={() => requestAddCard()}
					class={[
						'bg-accent-400 hover:bg-accent-300 text-base-950 focus-visible:outline-accent-600 fixed right-4 bottom-4 z-30 flex cursor-pointer items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2',
						(cardSettingsOpen || selectedCard) && 'max-lg:hidden',
						// An empty page offers its first cards in place; on a phone those start below the fold.
						items.length === 0 && 'sm:hidden'
					]}
					aria-label="Add card"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="2.5"
						stroke="currentColor"
						class="size-5"
					>
						<path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15"></path>
					</svg>
					Add card
				</button>
			{/if}
		{/if}
	</ContextProvider>
</div>
