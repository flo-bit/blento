/**
 * The v3 editor's state: the kit's headless core (`createPageEditor`) in `$state.raw`, plus what
 * only the UI knows (the page open, the current section, the arrangement shown, choosers, the
 * publish state). Every change to the records is a core command, so undo, drafts and the save
 * pipeline see all of them.
 */
import * as TID from '@atcute/tid';
import { count } from '../product.ts';
import type { SiteIcons } from './site-icons.ts';
import { siteImage } from '../page/site-images.ts';
import { isLayout, type Layout } from '../og/card.ts';
import { readShare } from '../og/read.ts';
import { siteTheme } from '../atmo/theme.ts';
import type { StoryDetails } from '../components/qr/website.ts';
import { profileStyle, readHeader, type ProfileStyle } from '../page/header.ts';
import { addMenuPage, setProfileStyle, startMenu } from './header.ts';
import {
	configuredFeed,
	gallerySources,
	feedTitle,
	newFeed,
	readFeed,
	withFeed,
	type Feed
} from '../page/feed.ts';
import { centered, readFrame, withFrame, type ImageFrame } from '../page/image-frame.ts';
import { canonicalPlyr } from '../page/cards/plyr/canonical.ts';
import {
	AUTO,
	cardLooks,
	eligibleLooks,
	explicitLook,
	looksOf,
	newMapStyle,
	supportsAlbum,
	withLook
} from '../page/look.ts';
import { storedSong } from '../page/cards/music/address.ts';
import { musicCard, musicLink, musicSource } from './music-link.ts';
import { articleStyle } from '../page/article.ts';
import { articleCard, readArticle, editArticle } from './article-card.ts';
import { unlistedVimeo, videoSource } from '../page/video-link.ts';
import { SvelteMap } from 'svelte/reactivity';
import {
	applyDrafts,
	reload,
	reapplyDraft,
	blankDocument,
	blankSection,
	cellsOf,
	cellOf as gridCellOf,
	editedOnOf,
	isEditableGrid,
	itemOf,
	mirrorLayout,
	setItemCell,
	coreCardForNew,
	coreCardType,
	editCalls,
	everyId,
	tasksOf,
	locate,
	matchCoreCard,
	newCardNode,
	pageOf,
	pasteFile,
	profileNode,
	setPositionOfNewItem,
	slugify,
	uniquePath,
	deletePage as deleteDraftPage,
	setDraftHome,
	toggleNavigation,
	navigationOf,
	pageUri,
	titleOf,
	setTitle,
	setPreset,
	setColor,
	setScheme,
	startSite,
	isBlank,
	writeColor,
	type CardSettings,
	type CommandCall,
	type CoreCardType,
	type CorePageEditor,
	type EditorSnapshot,
	type GridItem,
	type PageDocument,
	type PageTask,
	type RecordDraft,
	type SaveResult,
	type StoredPage
} from '@atmo-dev/kit/page-editor/core';
import { toUri, appLinkUri, type PageNode } from '@atmo-dev/kit/page';
import {
	cellOf,
	contentOf,
	holdsCards,
	newGrid,
	kindOf,
	profileOf,
	profilePosition,
	sectionName,
	sectionsOf,
	type Cell,
	type ProfilePosition
} from './document.ts';
import { risen } from './canvas/rules.ts';
import {
	isRecipe,
	recipeSections,
	recipes,
	isRetired,
	isSimpleLayout,
	type Starter,
	type SimpleLayout
} from './recipes.ts';
import { isSticker } from '../page/stickers.ts';
import { newTile, webTile } from './webtile.ts';
import { atmochiPet, newPet } from './atmochi.ts';
import { newPinned, pinnedPost } from './pinned.ts';
import { tileAddress } from '../page/webtile.ts';
import { grainAddress, type GrainAddress } from '../page/cards/grain/grain.ts';
import { isSectionPhoto } from '../page/section-photo.ts';
import { photoFor, stylePhoto } from './section-photo.ts';
import { imageChanges } from './image-changes.ts';
import { snapshotOf as eventSnapshot, coverField } from '../page/cards/event/snapshot.ts';
import { writePageEvent } from './page-event.ts';
import { MapSnapshots, type MapCapture } from './map-snapshot.svelte.ts';
import { drawingReplay } from './drawing-recovery.ts';
import { blockOptions, isBlock, patchBlock, type BlockOptions } from '../page/blocks.ts';
import { withBoard } from '../page/board.ts';
import { isPageLink } from './destination.ts';
import {
	isCanvas,
	placeCard,
	readCanvas,
	remapRefs,
	withCanvas,
	writeCanvas,
	type CanvasOptions
} from '../page/canvas.ts';
import { sectionLook, withSectionLook, type SectionLook } from '../page/section-look.ts';
import { sections, type SectionKind } from '../page/sections.ts';
import { isSocialGroup, lookKey, SOCIAL_PRESET, type SocialGroup } from '../page/social.ts';
import { bigSocialSettings, socialBatch, socialNode } from './social.ts';
import { replaceSide, splitPanel, splitSide, type SplitSlot } from '../page/split.ts';
import {
	placement,
	acceptsContent,
	stillValid,
	changed,
	type Entry,
	type Placement
} from './placement.ts';
import { layouts as photoLayouts, preferences } from '../page/media-layout.ts';
import { cardKind, fitsCard, freeCell, withoutCanvasCard } from './compose.ts';
import { cardSlot, replaceCard, type CardSlot } from '../page/card.ts';
import {
	elementFor,
	elementOf,
	elements,
	fits,
	liveFeed,
	registry,
	socialIcons,
	type Element
} from './registry.ts';

type Data = Record<string, unknown>;
/** A web address a page link is written through, never stored. */
const PAGE_STAND_IN = 'https://page.invalid/';
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

export type Arrangement = 'default' | 'wide';
export type PublishState = 'idle' | 'saving' | 'conflict';
export type AddKind = 'elements' | 'sections' | 'page' | 'sticker';

const SEVERAL_KEY = 'page-editor:several-sections';

// Capture just the public fields, before draft replay or after a confirmed save.
// A draft retains its base CIDs, so a CID alone is not proof of publication.
function shareDetails(doc: PageDocument) {
	if (!doc.site.cid) return;
	const site = doc.site.value;
	const home = doc.pages.find(
		(page) => site.home === `at://${doc.did}/page.atmo.page/${page.rkey}`
	);
	const page = home?.cid ? home.value : undefined;
	const image = siteImage(page, 'openGraphImage') ?? siteImage(site, 'openGraphImage');
	let story: StoryDetails | undefined;
	if (page) {
		try {
			// Project the same visible, owner-blob-only content as the OG card. Don't
			// retain a live document, uploaded bytes, link targets or editor tasks.
			const content = readShare({ site, page }, true);
			story = {
				theme: siteTheme(site.theme, page.theme),
				description: content.description,
				photos: content.photos.slice(0, 4).map(({ cid }) => cid),
				links: content.links.slice(0, 3).map(({ title }) => title),
				grid: content.grid,
				media: content.media,
				rows: content.rows,
				split: content.split,
				avatar: content.avatar?.cid
			};
		} catch {
			// A malformed legacy section must not stop loading or saving the editor.
		}
	}
	return {
		title: typeof site.name === 'string' ? site.name.trim() : undefined,
		imageCid: image?.ref.$link,
		story
	};
}

/** Where the rest of a Grid goes once `at.node` is deleted from it (`risen`), per arrangement. */
function closeGap(at: { node: PageNode; parent?: PageNode }) {
	const grid = at.parent;
	if (!grid || kindOf(grid) !== 'grid' || !isEditableGrid(grid) || isCanvas(grid)) return [];
	const rest = (grid.children ?? []).filter((node) => node.id !== at.node.id);
	const lead = editedOnOf(cellsOf(grid));
	const next = new Map(rest.map((node) => [node.id, itemOf(node)]));
	// While one arrangement follows the other, only the leading one is edited and then mirrored.
	const arrangements: Arrangement[] =
		lead === 1 ? ['wide'] : lead === 2 ? ['default'] : ['wide', 'default'];
	for (const arrangement of arrangements) {
		const cards = rest.map((node) => ({ id: node.id, cell: cellOf(node, arrangement) }));
		for (const { id, cell } of risen(cards, cellOf(at.node, arrangement)))
			setItemCell(next.get(id)!, arrangement, cell);
	}
	if (lead === 1 || lead === 2) mirrorLayout([...next.values()], lead === 2);
	return (['wide', 'default'] as const).flatMap((arrangement) => {
		const cells = rest.flatMap((node) => {
			const cell = gridCellOf(next.get(node.id)!, arrangement);
			const old = cellOf(node, arrangement);
			return old.x === cell.x &&
				old.y === cell.y &&
				old.width === cell.width &&
				old.height === cell.height
				? []
				: [
						{
							node: node.id,
							cell: { x: cell.x, y: cell.y, width: cell.width, height: cell.height }
						}
					];
		});
		return cells.length ? [{ arrangement, cells }] : [];
	});
}

export class EditorState {
	projects?: ReturnType<typeof import('./projects.ts').guestProjects>;
	core: CorePageEditor;
	readonly imageChanges = imageChanges(this);
	readonly mapSnapshots = new MapSnapshots();
	readonly eventCovers: string[] = [];
	#withSnapshot(node: PageNode, tasks: PageTask[], settings: CardSettings) {
		return this.mapSnapshots.apply(
			node,
			tasks,
			this.page.key ?? this.open,
			{ page: this.page.value.theme, site: this.doc.site.value.theme },
			settings.mapCapture as MapCapture | undefined
		);
	}
	snap = $state.raw<EditorSnapshot>(null!);
	/** Record key of the page shown. */
	open = $state('');
	/** The section new elements go to, when it still exists. */
	currentId = $state<string | null>(null);
	/** An explicit card destination. Keep the original Split for stale dialog checks. */
	slot = $state.raw<({ section: string } & Cell) | SplitSlot | CardSlot | null>(null);
	insertion = $state.raw<Placement>();
	beginAdd(
		entry: Entry = 'global',
		anchor?: PageNode,
		slot: EditorState['slot'] | { section: string; index: number } = null
	) {
		const target = placement(this, entry, anchor);
		if (slot && 'index' in slot) {
			this.insertion = { ...target, drop: { page: this.open, ...slot } };
			this.slot = null;
		} else {
			this.insertion = target;
			this.slot = slot ?? (target.collection ? null : cardSlot(this.open));
		}
	}
	endAdd() {
		this.insertion = undefined;
		this.slot = null;
	}
	get validAdd() {
		return !this.insertion || stillValid(this, this.insertion);
	}
	get insertionIndex() {
		if (this.insertion) return this.insertion.index;
		return this.section ? this.sections.indexOf(this.section) + 1 : this.sections.length;
	}
	get splitSlot() {
		return this.slot && 'split' in this.slot ? this.slot : undefined;
	}
	/** The one card of a Card section: a section to create with it, or the card to replace. */
	get cardSlot() {
		return this.slot && 'card' in this.slot ? this.slot : undefined;
	}
	/** Opens the card picker for a Card section. The canvas owns the dialog. */
	pickCard?: (section?: PageNode) => void;
	/** The arrangement edited. */
	arrangement = $state<Arrangement>('wide');
	/** A narrow Grid uses phone cells without changing the device for the rest of the page. */
	// A desktop page can contain a grid below the published grid's wide breakpoint.
	readonly compactGrids = new SvelteMap<string, boolean>();
	gridArrangement(section?: PageNode): Arrangement {
		return section &&
			(this.compactGrids.get(section.id) ||
				(sectionLook(section).width ?? section.style?.width) === 'narrow')
			? 'default'
			: this.arrangement;
	}
	/** How much smaller the page is drawn (the desktop arrangement on a phone). */
	zoom = $state(1);
	/** The selected element's settings are open. */
	settingsOpen = $state(false);
	/** This device asked for several sections (a page that has several shows them anyway). */
	severalPreferred = $state(false);
	/** A local workspace can lock layout tools without changing the document or device preference. */
	contentOnly = $state(false);
	publish = $state<PublishState>('idle');
	partialPublish = $state(false);
	publishedDetails = $state.raw<ReturnType<typeof shareDetails>>();
	get unpublished() {
		return this.doc.origin !== 'stored' && this.doc.site.cid === null;
	}
	get partialMessage() {
		return this.unpublished
			? 'Some pages were saved, but your new site isn’t live yet.'
			: 'Publishing stopped. Some changes are already public. Check your site before retrying.';
	}
	get publishLabel() {
		if (this.snap.saving || this.publish === 'saving') return 'Publishing…';
		if (this.unpublished) return 'Publish';
		return this.dirty ? 'Publish changes' : 'Published';
	}
	discarding = false;
	draftDiscarded = $state(false);
	checkDraftGeneration?: () => Promise<boolean>;
	reapplying = $state(false);
	/** Drafts whose base changed: offered to reapply. */
	stale = $state.raw<RecordDraft[]>([]);
	/** A short message at the bottom, with an optional action. */
	note = $state<{ text: string; action?: { label: string; run: () => void } } | null>(null);
	#noteTimer: ReturnType<typeof setTimeout> | undefined;
	#load: () => Promise<PageDocument>;
	/** The already resolved repository endpoint, only while this editor belongs to the viewer. */
	ownerPds?: () => string | undefined;
	canUploadVideo?: () => boolean;
	grainGalleries?: () => Promise<(GrainAddress & { name: string })[]>;
	publications?: () => Promise<{ uri: string; name: string; url?: string }[]>;
	/** The signed-in owner's handle, for naming their own sources. */
	ownerHandle = $state<string>();
	/** What a connected list currently shows on the canvas, for labels and layout thumbnails. */
	listEntries?: (id: string) => import('../page/types.ts').ListEntry[] | undefined;

	constructor(
		core: CorePageEditor,
		load: () => Promise<PageDocument>,
		readonly contentFirst = false
	) {
		this.core = core;
		this.#load = async () => {
			const stored = await load();
			this.publishedDetails = shareDetails(stored);
			return stored;
		};
		this.snap = core.get();
		this.publishedDetails = shareDetails(this.doc);
		this.open = this.home?.rkey ?? core.get().doc.pages[0].rkey;
		core.subscribe((snapshot) => {
			const changed = snapshot.doc !== this.snap.doc;
			// A deletion's Undo must never undo a different, more recent edit.
			if (changed && this.note?.action?.label === 'Undo') this.note = null;
			this.snap = snapshot;
			if (changed) this.imageChanges.prune(PAGE_STAND_IN);
			if (!pageOf(snapshot.doc, this.open))
				this.open = this.home?.rkey ?? snapshot.doc.pages[0].rkey;
		});
		if (contentFirst) {
			this.contentOnly = true;
			return;
		}
		try {
			this.severalPreferred = localStorage.getItem(SEVERAL_KEY) === '1';
		} catch {
			// No storage: the choice lasts for this visit.
		}
	}

	// --- Reading -----------------------------------------------------------------------------

	get doc() {
		return this.snap.doc;
	}
	get did() {
		return this.doc.did;
	}
	get home(): StoredPage | undefined {
		const home = String(this.doc.site.value.home ?? '');
		return this.doc.pages.find((page) => home.endsWith(`/${page.rkey}`));
	}
	get page(): StoredPage {
		return pageOf(this.doc, this.open) ?? this.doc.pages[0];
	}
	/** Pages with an address of their own (not item pages). */
	get pages(): StoredPage[] {
		return this.doc.pages.filter(
			(page) => typeof page.value.path === 'string' && !page.value.path.includes(':')
		);
	}
	/** Something to publish: an edit, or a site not stored yet (a legacy site migrates on its first save). */
	get dirty() {
		return (
			this.mapSnapshots.pending || this.snap.dirty || (this.doc.site.cid === null && !this.blank)
		);
	}
	get hasDiscardableChanges() {
		return (
			!!this.doc.site.cid &&
			this.snap.dirty &&
			// Repairs on open can mark a site dirty without a single local edit.
			(this.snap.canUndo || this.snap.canRedo) &&
			!this.partialPublish &&
			!this.stale.length &&
			!this.reapplying
		);
	}
	get blank() {
		return isBlank(this.doc);
	}
	get sections() {
		return sectionsOf(this.page);
	}
	get content() {
		return contentOf(this.page);
	}
	get profile() {
		return profileOf(this.page);
	}
	/** Section controls show once a page has several sections, or when the device asked. */
	get several() {
		if (this.contentFirst) return !this.contentOnly;
		return this.severalPreferred || this.content.length > 1;
	}
	get canInsertCard() {
		return (
			!!this.splitSlot ||
			!!this.cardSlot ||
			this.several ||
			!this.content.length ||
			holdsCards(this.section)
		);
	}
	preview = $state(false);
	setSeveral(on: boolean) {
		if (this.contentFirst) return;
		if (!on && this.content.length > 1) return;
		this.severalPreferred = on;
		try {
			localStorage.setItem(SEVERAL_KEY, on ? '1' : '0');
		} catch {
			// See the constructor.
		}
	}
	/** The current section for editing. Insertion uses the captured target, not this fallback. */
	get section(): PageNode | undefined {
		return this.content.find((node) => node.id === this.currentId) ?? this.content.at(-1);
	}
	get selection() {
		return this.snap.selection?.page === this.open ? this.snap.selection : null;
	}
	get selected(): string | null {
		return this.selection?.nodes[0] ?? null;
	}
	find(id: string) {
		return locate(this.doc, this.open, id);
	}
	get selectedNode(): PageNode | undefined {
		return this.selected ? this.find(this.selected)?.node : undefined;
	}
	get pageTasks() {
		const key = this.page.key ?? this.open;
		return this.doc.tasks.filter((task) => task.page === key);
	}
	typeOf(node: PageNode): CoreCardType | undefined {
		// A composed row may have the same native fallback as a single-source
		// card. Never offer its card-specific controls.
		if (articleStyle(node)) return elementOf('link')?.type;
		if (configuredFeed(node)) return liveFeed;
		if (isSocialGroup(node)) return socialIcons;
		if (webTile.match(node)) return webTile;
		if (eventSnapshot(node)) return elementOf('event')?.type;
		const plyr = obj(node.content).provider === 'plyrfm' && canonicalPlyr(obj(node.content).uri);
		if (plyr) return elementOf(plyr.cardType)?.type;
		const song = storedSong(obj(node.content));
		if (song) return elementOf(song.cardType)?.type;
		if (atmochiPet.match(node)) return atmochiPet;
		if (pinnedPost.match(node)) return pinnedPost;
		return matchCoreCard(node, { did: this.did, tasks: this.pageTasks } as never);
	}
	elementOf(node: PageNode): Element | undefined {
		const type = this.typeOf(node);
		return type && elements.find((entry) => entry.type.type === type.type);
	}
	/** What a node is called in titles. */
	nameOf(node: PageNode): string {
		if (!this.find(node.id)?.parent) return sectionName(node);
		const feed = configuredFeed(node);
		if (feed) return feedTitle(feed);
		return this.elementOf(node)?.name ?? this.typeOf(node)?.meta.name ?? 'Element';
	}
	sectionName = (node: PageNode) => {
		const label = sectionName(node);
		if (kindOf(node) === 'card' && label === 'Card' && node.children?.length === 1)
			return this.nameOf(node.children[0]);
		return label;
	};
	pageTitle(page: StoredPage): string {
		const title = typeof page.value.title === 'string' ? page.value.title.trim() : '';
		if (title) return title;
		if (page === this.home) return 'Home';
		return typeof page.value.path === 'string' ? page.value.path : 'Page';
	}
	get menu() {
		return navigationOf(this.doc);
	}
	inMenu(page: StoredPage) {
		const uri = pageUri(this.doc, page.rkey);
		return this.menu.some((item) => item.uri === uri);
	}
	profileOf(page: StoredPage): ProfilePosition {
		return profileStyle(readHeader(page.value.theme)) === 'hidden' ? 'none' : profilePosition(page);
	}
	/** Elements that fit where the next one goes: some only fit a card grid. */
	get fitting(): Element[] {
		const kind =
			this.splitSlot || this.cardSlot || this.insertion?.implicit
				? 'grid'
				: cardKind(this.#target().section);
		const target = this.insertion;
		return elements.filter((entry) =>
			target?.collection && !target.implicit ? acceptsContent(target, entry) : fits(kind, entry)
		);
	}

	// --- Running -----------------------------------------------------------------------------

	#run(calls: CommandCall[]) {
		if (!calls.length) return true;
		const { failed } = this.core.runAll(calls);
		if (failed.length) console.warn('v3: commands failed', failed);
		return !failed.length;
	}
	/** Runs a draft edit (pages, sections, look) as one undo step. */
	edit(change: (draft: Parameters<Parameters<typeof editCalls>[1]>[0]) => void) {
		try {
			const { calls } = editCalls(this.doc, change);
			return this.#run(calls);
		} catch (error) {
			this.say(error instanceof Error ? error.message : String(error));
			return false;
		}
	}
	select(id: string | null, settings = false) {
		this.core.select(id ? { page: this.open, nodes: [id] } : null);
		this.settingsOpen = !!id && settings;
		const where = id ? this.find(id) : undefined;
		if (!where) return;
		// The section it is in (a top-level node is its own section).
		const top = sectionsOf(this.page).find(
			(node) => node.id === (where.path.length > 1 ? sectionsOf(this.page)[where.path[0]].id : id)
		);
		if (top && !isSticker(top) && !isSectionPhoto(top) && kindOf(top) !== 'profile')
			this.currentId = top.id;
	}
	// Reset stateful legacy field components when history replaces their values.
	historyRevision = $state(0);
	undo() {
		this.mapSnapshots.flush();
		this.core.undo();
		this.historyRevision++;
	}
	redo() {
		this.mapSnapshots.flush();
		this.core.redo();
		this.historyRevision++;
	}
	runNoteAction() {
		const action = this.note?.action;
		this.note = null;
		action?.run();
	}
	say(text: string, action?: { label: string; run: () => void }) {
		clearTimeout(this.#noteTimer);
		this.note = { text, action };
		this.#noteTimer = setTimeout(() => (this.note = null), 5000);
	}
	openPage(rkey: string) {
		this.open = rkey;
		this.currentId = null;
		this.slot = null;
		this.select(null);
	}

	// --- Elements ----------------------------------------------------------------------------

	/** A default Split side needs no stored placeholder or sample content. */
	resetSplitSide() {
		const slot = this.splitSlot;
		this.slot = null;
		if (!slot || slot.page !== this.open || this.find(slot.section)?.node !== slot.original)
			return this.say('This Split changed. Choose a side again.');
		const next = replaceSide(slot.original, slot.split);
		if (!next) return this.say('This side contains other content. Add a new Split instead.');
		this.replaceBlock(next);
	}

	/** Where an element goes: the picked slot's section, the current one, or a new cards section. */
	#target(firstLink = false): { section: PageNode; calls: CommandCall[] } {
		if (firstLink) {
			const id = this.#freeSectionId('links');
			return {
				section: blankSection('links', id),
				calls: [
					{
						name: 'addSection',
						args: { page: this.open, preset: 'links', id, index: this.sections.length }
					}
				]
			};
		}
		const solo = this.cardSlot;
		if (solo) {
			// A new Card section is inserted together with its card, never before it.
			const section =
				(solo.card === 'replace' && this.content.find((node) => node.id === solo.section)) ||
				({ ...blankSection('links', ''), preset: 'card' } as PageNode);
			return { section, calls: [] };
		}
		const picked =
			this.insertion?.collection ?? this.content.find((node) => node.id === this.slot?.section);
		if (picked && (this.splitSlot || holdsCards(picked))) return { section: picked, calls: [] };
		const current = this.section;
		if (current && holdsCards(current)) return { section: current, calls: [] };
		const id = this.#freeSectionId('grid');
		const index = current ? this.sections.indexOf(current) + 1 : this.sections.length;
		return {
			section: newGrid(id),
			calls: [{ name: 'addSection', args: { page: this.open, preset: 'grid', id, index } }]
		};
	}
	#freeSectionId(base: string) {
		const taken = everyId(sectionsOf(this.page));
		if (!taken.has(base)) return base;
		for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
	}

	/**
	 * Adds an element: a new node of its type with `settings` (else its blank settings), placed in
	 * the picked slot or the first free place. Returns the new node's id, or an error to show.
	 */
	addElement(
		element: Element,
		settings?: CardSettings,
		tx?: ReturnType<CorePageEditor['transaction']>
	): { id: string } | { error: string } {
		if (element.type === socialIcons) {
			const batch = socialBatch(String(settings?.href ?? ''));
			if ('error' in batch) return batch;
			return this.addNode(
				socialIcons,
				{},
				{ group: { links: batch.links, align: 'center', verticalAlign: 'center' } },
				tx
			);
		}
		const type =
			coreCardForNew(element.type.cardType, settings ?? {}) ??
			coreCardType(element.type.type) ??
			element.type;
		const values = settings ?? structuredClone(type.create?.blank?.() ?? {});
		// A new text or heading starts empty and is typed into at once (round 3).
		if (!settings && (type.type === 'text' || type.type === 'section')) values.text = '';
		return this.addNode(type, values, undefined, tx);
	}

	addNode(
		type: CoreCardType,
		settings: CardSettings,
		input?: { file: File; url: string } | { group: SocialGroup } | { feed: Feed },
		tx?: ReturnType<CorePageEditor['transaction']>
	): { id: string } | { error: string } {
		if (!this.validAdd) return { error: changed };
		const entry = elementFor(type);
		if (this.insertion?.collection && entry && !acceptsContent(this.insertion, entry)) {
			if (!this.insertion.implicit) return { error: 'Choose a compatible destination.' };
			this.slot = cardSlot(this.open);
		}
		const feed = input && 'feed' in input ? input.feed : undefined;
		const file = input && 'file' in input ? input : undefined;
		const group = input && 'group' in input ? input.group : undefined;
		// A page of this site: written through a stand-in address, then set on the new link.
		const target = isPageLink(this.did, settings.href) ? settings.href : undefined;
		if (target) settings = { ...settings, href: PAGE_STAND_IN };
		if (type.cardType === 'link' && !toUri(settings.href) && !appLinkUri(settings.href))
			return { error: 'Enter a valid link.' };
		if (!this.canInsertCard) return { error: 'Use Add to place content below this section.' };
		const split = this.splitSlot;
		const slot = this.slot && 'x' in this.slot ? this.slot : null;
		// Only the first ordinary link on a blank page starts a List. Explicit slots,
		// replacements and Add below an existing section keep their chosen placement.
		const firstLink =
			type.cardType === 'link' &&
			settings.article !== true &&
			this.cardSlot?.card === 'new' &&
			this.cardSlot.page === this.open &&
			!this.content.length;
		const { section, calls } = this.#target(firstLink);
		if (
			split &&
			(split.page !== this.open || section !== split.original || kindOf(section) !== 'split')
		)
			return { error: 'This Split changed. Choose a side again.' };
		const solo = firstLink ? null : this.cardSlot;
		if (solo && (solo.page !== this.open || (solo.card === 'replace' && section !== solo.original)))
			return { error: 'This section changed. Choose a card again.' };
		if (!split && !solo) this.slot = null;
		if (feed && !split && !solo && cardKind(section) === 'gallery' && !gallerySources(feed.sources))
			return { error: 'Choose photos for a gallery.' };
		if (!fits(split || solo ? 'grid' : cardKind(section), entry))
			return { error: 'Could not add it here.' };
		const id = this.core.freeId(this.open);
		const grid = sections[kindOf(section)].view === 'grid';
		const size = type.size;
		const item: GridItem = {
			id,
			x: 0,
			y: 0,
			w: size?.wide?.default?.width ?? 4,
			h: size?.wide?.default?.height ?? 4,
			mobileX: 0,
			mobileY: 0,
			mobileW: size?.default?.width ?? 4,
			mobileH: size?.default?.height ?? 4
		};
		const drop = this.insertion?.drop;
		const siblings = grid && cellsOf(section);
		if (siblings) setPositionOfNewItem(item, siblings);
		if (siblings && !isCanvas(section) && drop?.point) {
			const arrangement = this.gridArrangement(section);
			setItemCell(item, arrangement, freeCell({ type }, section, arrangement, drop.point));
			// Match Kit's move rule, using the lead before insertion. Only reflow the
			// following arrangement: the active drop may deliberately leave a gap.
			const mobile = arrangement === 'default';
			const lead = editedOnOf(siblings);
			if (!lead || lead === (mobile ? 2 : 1)) {
				mirrorLayout([...siblings, item], mobile);
				const other = mobile ? 'wide' : 'default';
				const cells = siblings.map((s) => ({ node: s.id, cell: gridCellOf(s, other) }));
				if (cells.length)
					calls.push({ name: 'setCells', args: { page: this.open, arrangement: other, cells } });
			}
		}
		const placement = grid
			? ({
					$type: 'page.atmo.placement#gridCell',
					default: { x: item.mobileX, y: item.mobileY, width: item.mobileW, height: item.mobileH },
					wide: { x: item.x, y: item.y, width: item.w, height: item.h }
				} as PageNode['placement'])
			: undefined;
		const pasted = file && pasteFile(this.doc, file.file, file.url, { page: this.open, id });
		if (file && pasted?.name !== 'insertNode') return { error: 'Could not add that image.' };
		const made = feed
			? {
					node: withFeed(
						{
							id,
							kind: 'container',
							preset: 'list',
							layout: { $type: 'page.atmo.layout#flow' },
							...(placement ? { placement } : {})
						},
						feed
					),
					tasks: []
				}
			: type === webTile
				? newTile(settings, id, placement)
				: group
					? {
							node: socialNode(
								{ id, kind: 'container', ...(placement ? { placement } : {}) },
								group,
								everyId(this.sections)
							),
							tasks: []
						}
					: pasted?.name === 'insertNode'
						? {
								node: { ...pasted.args.node, ...(placement ? { placement } : {}) },
								tasks: pasted.args.tasks ?? []
							}
						: type === atmochiPet
							? newPet(this.did, this.page.key ?? this.open, id, placement)
							: type === pinnedPost
								? newPinned(settings, this.did, this.page.key ?? this.open, id, placement)
								: type.cardType === 'event' && settings.event
									? writePageEvent(
											{ id, kind: 'leaf', ...(placement && { placement }) },
											[],
											this.page.key ?? this.open,
											settings,
											this.eventCovers
										)
									: newCardNode(type, settings, {
											id,
											page: this.page.key ?? this.open,
											did: this.did,
											...(type.defaultColor ? { color: type.defaultColor } : {}),
											...(placement ? { placement } : {})
										});
		if ('error' in made) return made;
		if (type.cardType === 'link' && settings.article === true)
			Object.assign(made, articleCard(made.node, made.tasks, settings.document));
		if (target) {
			if (made.node.content?.$type !== 'page.atmo.content#link')
				return { error: 'Could not link to that page.' };
			made.node = { ...made.node, content: { ...made.node.content, uri: target } } as PageNode;
		}
		if (type.cardType === 'mapLocation') {
			const style = { ...made.node.style, ...newMapStyle };
			made.node = withLook(
				{ ...made.node, style },
				type.cardType,
				typeof settings.look === 'string' ? settings.look : undefined
			);
			Object.assign(made, this.#withSnapshot(made.node, made.tasks, settings));
		}
		// Both picker choices override defaults. An ordinary paste still inherits its Look.
		const collection = type.cardType === 'plyr-fm-collection' && supportsAlbum(settings.href);
		const album = collection && settings.look === 'album';
		if (collection && (settings.look === 'album' || settings.look === AUTO))
			made.node = withLook(made.node, type.cardType, settings.look);
		if (split) {
			const next = replaceSide(section, split.split, made.node);
			if (!next) return { error: 'This side contains other content. Add a new Split instead.' };
			const kept = tasksOf(this.doc, this.page, everyId([next]));
			if (!this.replaceBlock(next, [...kept, ...made.tasks]))
				return { error: 'Could not change this side.' };
			this.slot = null;
			this.select(id);
			return { id };
		}
		if (solo) {
			let ok: boolean;
			if (solo.card === 'new') {
				const preset = type.cardType === 'grain-gallery' ? 'gallery' : 'card';
				const node: PageNode = {
					...blankSection('links', this.#freeSectionId(preset)),
					preset,
					children: [made.node]
				};
				delete node.style;
				ok = this.#run([
					{
						name: 'insertNode',
						args: {
							page: this.open,
							node,
							index: this.insertionIndex,
							...(made.tasks.length ? { tasks: made.tasks } : {})
						}
					}
				]);
			} else {
				const next = replaceCard(section, made.node);
				if (!next)
					return { error: 'This section holds other content. Add a new Card section instead.' };
				const kept = tasksOf(this.doc, this.page, everyId([next]));
				ok = this.replaceBlock(next, [...kept, ...made.tasks]);
			}
			if (!ok) return { error: 'Could not add this card.' };
			this.slot = null;
			this.currentId = this.find(id)?.parent?.id ?? this.currentId;
			this.select(id);
			if (solo.card === 'replace')
				this.say('Card replaced', { label: 'Undo', run: () => this.undo() });
			return { id };
		}
		if (isCanvas(section) && !calls.length) {
			// One change: the card and its place on the canvas, where the editor is looking.
			const next = placeCard(section, made.node, drop?.point ?? this.canvasCenter.get(section.id));
			const tasks = [...tasksOf(this.doc, this.page, everyId([section])), ...made.tasks];
			const args = { page: this.open, node: next, tasks };
			const result = tx ? tx.run('replaceNode', args) : this.core.run('replaceNode', args);
			if ('error' in result) return { error: 'Could not add it here.' };
			this.currentId = section.id;
			this.select(id);
			return { id };
		}
		const all: CommandCall[] = [
			...calls,
			{
				name: 'insertNode',
				args: {
					page: this.open,
					node: made.node,
					parent: section.id,
					...(drop?.index !== undefined && { index: drop.index }),
					...(made.tasks.length ? { tasks: made.tasks } : {})
				}
			}
		];
		// Empty-grid shortcuts should not shrink a feed or a full tracklist.
		// Still honor a specific gap in an existing layout.
		if (
			grid &&
			slot &&
			slot.section === section.id &&
			(!(feed || album) || section.children?.length)
		) {
			const arrangement = this.gridArrangement(section);
			const own =
				arrangement === 'wide' ? { w: item.w, h: item.h } : { w: item.mobileW, h: item.mobileH };
			const width = Math.min(slot.width > 1 ? slot.width : own.w, 8);
			const height = slot.height > 1 ? slot.height : own.h;
			all.push({
				name: 'setCell',
				args: {
					page: this.open,
					node: id,
					arrangement,
					cell: { x: Math.min(slot.x, 8 - width), y: slot.y, width, height }
				}
			});
		}
		if (tx) {
			for (const call of all) {
				if ('error' in tx.run(call.name, call.args as never))
					return { error: 'Could not add it here.' };
			}
		} else if (!this.#run(all)) return { error: 'Could not add it here.' };
		this.currentId = section.id;
		this.select(id);
		return { id };
	}

	/** Change the source atomically, retaining both grid arrangements and the section's styling. */
	replaceVideo(original: PageNode, element: Element, settings: CardSettings) {
		const at = this.find(original.id);
		if (this.preview || at?.node !== original || !at.parent)
			return 'This card changed. Choose it again.';
		const section = cardKind(at.parent);
		if (!fits(section === 'card' || section === 'split' ? 'grid' : section, element))
			return 'That video does not fit here.';
		const type = coreCardForNew(element.type.cardType, settings) ?? element.type;
		const made = newCardNode(type, settings, {
			id: original.id,
			page: this.page.key ?? this.open,
			did: this.did
		});
		if ('error' in made) return made.error;
		const node = {
			...original,
			content: made.node.content,
			presentation: made.node.presentation,
			fallback: made.node.fallback
		};
		const result = this.core.run('replaceNode', { page: this.open, node, tasks: made.tasks });
		if ('error' in result) return 'Could not change the video.';
	}

	/** A pasted address: the element it is (a YouTube link is a video), else a link. */
	detect(text: string, musicOnly = false): { element: Element; settings: CardSettings } | null {
		const fitting = this.fitting;
		if (musicOnly) return musicLink(text.trim(), fitting);
		const grain = grainAddress(text);
		const gallery = fitting.find((entry) => entry.type.cardType === 'grain-gallery');
		if (gallery && grain) return { element: gallery, settings: grain };
		if (text.trim().startsWith('at://')) {
			const element = fitting.find((entry) => entry.type === webTile);
			const pointer = tileAddress(text);
			return element && pointer ? { element, settings: { uri: pointer.uri } } : null;
		}
		let url: URL;
		try {
			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value, not state
			url = new URL(text.trim());
		} catch {
			return null;
		}
		if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
		const music = musicSource(text.trim(), fitting);
		if (music) return music;
		const video = videoSource(text);
		const source = video && fitting.find((entry) => entry.type.cardType === video.cardType);
		if (source && video) return { element: source, settings: video.settings };
		if (unlistedVimeo(url)) return null;
		const found = registry.fromUrl(url);
		const element = found && fitting.find((entry) => entry.type.type === found.type.type);
		if (
			found &&
			element &&
			!musicCard(element.type.cardType) &&
			!['grain-gallery', 'youtubeVideo'].includes(element.type.cardType)
		)
			return { element, settings: found.settings as CardSettings };
		const link = fitting.find((entry) => entry.type.cardType === 'link');
		return link ? { element: link, settings: { href: url.href } } : null;
	}

	addFromUrl(text: string, musicOnly = false) {
		const found = this.detect(text, musicOnly);
		if (!found) return null;
		return this.addElement(found.element, found.settings);
	}

	/** Each insertion sees the preceding cards' placements, but Undo removes the whole paste. */
	addFromUrls(links: string[], musicOnly = false) {
		if (links.length === 1) return this.addFromUrl(links[0], musicOnly);
		if (this.splitSlot) return { error: 'Paste one link at a time into a Split.' };
		if (this.cardSlot?.card === 'replace')
			return { error: 'A Card section holds one card. Paste one link.' };
		if (!this.validAdd) return { error: changed };
		const { currentId, slot, insertion, insertionIndex } = this;
		if (
			insertion?.implicit &&
			links.some((url) => {
				const found = this.detect(url, musicOnly);
				return found && !acceptsContent(insertion, found.element);
			})
		)
			this.slot = cardSlot(this.open);
		if (insertion?.collection) this.currentId = insertion.collection.id;
		// Validate once before the transaction. Every following insertion sees our own changes.
		this.insertion = undefined;
		const tx = this.core.transaction();
		let last: { id: string } | null = null;
		let committed = false;
		try {
			// A standalone batch is one List. Create it inside the same transaction so
			// invalid addresses and Undo never leave a stray empty container.
			if (this.cardSlot?.card === 'new') {
				if (this.cardSlot.page !== this.open) return { error: 'Choose the destination again.' };
				const id = this.#freeSectionId('links');
				const index = insertionIndex;
				const added = tx.run('addSection', { page: this.open, preset: 'links', index, id });
				if ('error' in added) return { error: added.error.message };
				this.slot = null;
				this.currentId = id;
			}
			const start = insertion?.drop?.index;
			for (const [i, link] of links.entries()) {
				if (start !== undefined && insertion?.collection)
					this.beginAdd('local', this.section, {
						section: insertion.collection.id,
						index: start + i
					});
				const found = this.detect(link, musicOnly);
				if (!found) return null;
				const result = this.addElement(found.element, found.settings, tx);
				if ('error' in result) return result;
				last = result;
			}
			tx.commit();
			this.insertion = undefined;
			committed = true;
			return last;
		} finally {
			if (!committed) {
				tx.cancel();
				this.currentId = currentId;
				this.slot = slot;
				this.insertion = insertion;
			}
		}
	}

	/** A picked image file: an image card that uploads the file when the site is published. */
	addImageFile(file: File, replace?: PageNode) {
		if (!replace && !this.canInsertCard)
			return this.say('Use Add to place an image below this section.');
		const image = elementOf('image');
		const { section } = this.#target();
		const where = replace && this.find(replace.id);
		const split = replace
			? where?.parent?.preset === 'split' && splitSide(replace.style)
			: this.splitSlot;
		const solo = replace ? where?.parent?.preset === 'card' : !!this.cardSlot;
		const story =
			!split && (where?.parent?.preset === 'split' || where?.parent?.preset === 'hero')
				? where.parent
				: undefined;
		if (replace && (where?.node !== replace || this.typeOf(replace)?.cardType !== 'image'))
			return this.say('This image changed. Choose it again.');
		if (!image || (!story && !split && !solo && !fits(kindOf(where?.parent ?? section), image))) {
			this.say('Could not add an image here.');
			return;
		}
		const url = URL.createObjectURL(file);
		if (replace) {
			const call = pasteFile(this.doc, file, url, {
				page: this.open,
				id: `${replace.id}-swap`
			});
			if (!call || call.name !== 'insertNode' || !where) {
				URL.revokeObjectURL(url);
				return;
			}
			const settings = this.settingsOf(replace);
			// Keep the chosen row shape, but start the replacement photo centered.
			const node = withFrame(
				{
					...replace,
					...call.args.node,
					...(replace.presentation?.$type === 'page.atmo.presentation#image' && {
						presentation: replace.presentation
					}),
					style: { ...replace.style, ...call.args.node.style },
					id: replace.id
				},
				{ ...centered, ratio: readFrame(replace.style).ratio }
			);
			const href = toUri(settings.href);
			if (node.content?.$type === 'page.atmo.content#link') {
				const prior =
					replace.content?.$type === 'page.atmo.content#link' ? { ...replace.content } : {};
				if ('image' in prior) delete prior.image;
				node.content = {
					...prior,
					...node.content,
					...(href && { uri: href as `${string}:${string}` })
				};
			}
			// Only the photo and its crop change. Keep sibling uploads (and any icon
			// on this link), placement, labels and extension fields in the same edit.
			const tasks = tasksOf(this.doc, this.page, everyId([story ?? replace])).filter(
				(t) =>
					t.node !== replace.id ||
					!('field' in t) ||
					(t.field !== 'content.image' && t.field !== 'content')
			);
			for (const task of call.args.tasks ?? [])
				tasks.push({
					...task,
					node: replace.id,
					...(settings.alt ? { alt: settings.alt } : {})
				} as PageTask);
			const updated = story
				? {
						...patchBlock(story, { phoneFrame: undefined }),
						children: story.children?.map((child) => (child.id === replace.id ? node : child))
					}
				: node;
			if (!this.#run([{ name: 'replaceNode', args: { page: this.open, node: updated, tasks } }])) {
				URL.revokeObjectURL(url);
				this.say('Could not replace the image.');
			}
			return;
		}
		const result = this.addNode(image.type, {}, { file, url });
		if ('error' in result) {
			URL.revokeObjectURL(url);
			this.say(result.error);
		}
	}

	setImageFrame(node: PageNode, frame: ImageFrame) {
		const result = this.core.run('replaceNode', {
			page: this.open,
			node: withFrame(node, frame),
			tasks: tasksOf(this.doc, this.page, everyId([node]))
		});
		if ('error' in result) this.say(result.error.message);
	}

	/** A card's visual variant. One undoable edit that leaves content and placement alone. */
	setLook(node: PageNode, look?: string) {
		const result = this.core.run('replaceNode', {
			page: this.open,
			node: withLook(node, lookKey(node, this.typeOf(node)?.cardType), look),
			tasks: tasksOf(this.doc, this.page, everyId([node]))
		});
		if ('error' in result) this.say(result.error.message);
	}

	/** Change one theme hint, never the cards that inherit it. */
	setDefaultLook(scope: 'page' | 'site', cardType: string, value?: string) {
		const choices = looksOf(cardType);
		if (!choices.length || (value !== undefined && !choices.some((choice) => choice.id === value)))
			return;
		this.edit((draft) => {
			const target =
				scope === 'site' ? draft.site : draft.pages.find((page) => page.rkey === this.open)!;
			const theme = { ...obj(target.value.theme) };
			const defaults = { ...cardLooks(theme) };
			if (value === undefined) delete defaults[cardType];
			else defaults[cardType] = value;
			if (Object.keys(defaults).length) theme.cardLooks = defaults;
			else delete theme.cardLooks;
			if (Object.keys(theme).length) target.value.theme = theme;
			else delete target.value.theme;
		});
	}

	/** One large icon and a row of icons hold the same link. Switch between them in one undoable
	 * edit that keeps the card's id, placement, link, title, colour and icon image. */
	setSocialShape(node: PageNode, shape: 'single' | 'row'): string | undefined {
		const type = this.typeOf(node);
		const { id } = node;
		// What belongs to the link itself; everything else (caption, placement, colour, unknown
		// fields) belongs to the card and stays on the card in either shape.
		const LINK = ['content', 'presentation', 'fallback'] as const;
		const SHAPE = ['kind', 'preset', 'layout', 'children', 'generatedChildren', 'inputs'] as const;
		const cardOf = (from: PageNode) => {
			const rest: Record<string, unknown> = { ...from };
			for (const key of [...LINK, ...SHAPE]) delete rest[key];
			return rest as Partial<PageNode>;
		};
		let next: PageNode;
		let from = id,
			to = id;
		if (shape === 'row' && type?.type === 'bigsocial') {
			if (node.content?.$type !== 'page.atmo.content#link') return 'Select a social icon.';
			const taken = everyId(this.sections);
			let child = `social-1`;
			for (let n = 2; taken.has(child); n++) child = `social-${n}`;
			to = child;
			const card = cardOf(node);
			// Looks differ by shape: the icon's own Look waits on the link for the way back.
			const { look, ...style } = (node.style ?? {}) as Record<string, unknown>;
			const link: PageNode = { id: child, kind: 'leaf' };
			for (const key of LINK)
				if (node[key] !== undefined) Object.assign(link, { [key]: node[key] });
			if (look !== undefined) link.style = { look } as PageNode['style'];
			next = {
				...card,
				id,
				kind: 'container',
				preset: SOCIAL_PRESET,
				layout: {
					$type: 'page.atmo.layout#flow',
					direction: 'horizontal',
					wrap: true,
					align: 'center'
				},
				style: { ...style, align: 'center', verticalAlign: 'center' } as PageNode['style'],
				children: [link]
			};
		} else if (shape === 'single' && isSocialGroup(node) && node.children!.length === 1) {
			const parent = this.find(id)?.parent;
			if (parent && kindOf(parent) === 'links') return 'Use an icon row in a List.';
			const [link] = node.children!;
			from = link.id;
			const card = cardOf(node);
			const { align, verticalAlign, look, ...rest } = (node.style ?? {}) as Record<string, unknown>;
			void align;
			void verticalAlign;
			void look;
			const style = { ...link.style, ...rest };
			next = { ...cardOf(link), ...card, id, kind: 'leaf' };
			delete next.style;
			for (const key of LINK)
				if (link[key] !== undefined) Object.assign(next, { [key]: link[key] });
			if (Object.keys(style).length) next.style = style as PageNode['style'];
		} else return 'Choose a single icon.';
		// Tasks such as a pending icon upload follow the link to its new id.
		const tasks = tasksOf(this.doc, this.page, everyId([node])).map((task): PageTask =>
			task.node === from ? ({ ...task, node: to } as PageTask) : task
		);
		const result = this.core.run('replaceNode', { page: this.open, node: next, tasks });
		if ('error' in result) return result.error.message;
		this.select(id);
	}

	/** The group is one card for placement and history, but every link is a real child node. */
	saveSocial(
		group: SocialGroup,
		existing?: PageNode,
		change?: { index: number; image: Blob | null }
	): string | undefined {
		try {
			if (!existing) {
				const result = this.addNode(socialIcons, {}, { group });
				return 'error' in result ? result.error : undefined;
			}
			if (!isSocialGroup(existing)) return 'Select a social icons list.';
			const node = socialNode(existing, group, everyId(this.sections));
			let tasks = tasksOf(this.doc, this.page, everyId([node]));
			let url: string | undefined;
			if (change) {
				const child = node.children![change.index];
				if (child?.content?.$type !== 'page.atmo.content#link') return 'Select an icon.';
				delete child.content.icon;
				tasks = tasks.filter(
					(task) => !(task.node === child.id && 'field' in task && task.field === 'content.icon')
				);
				if (change.image) {
					url = URL.createObjectURL(change.image);
					tasks.push({
						kind: 'uploadImage',
						page: this.page.key ?? this.open,
						node: child.id,
						field: 'content.icon',
						url
					});
				}
			}
			const result = this.core.run('replaceNode', { page: this.open, node, tasks });
			if ('error' in result) {
				if (url) URL.revokeObjectURL(url);
				return result.error.message;
			}
		} catch (error) {
			return error instanceof Error ? error.message : 'Could not save your links.';
		}
	}

	/** Commit a music source only after the user confirms it, in one undo step. */
	changeMusic(node: PageNode, input: string) {
		const at = this.find(node.id);
		const previous = this.typeOf(node)?.cardType;
		if (
			this.preview ||
			at?.node !== node ||
			!at.parent ||
			!previous ||
			!musicCard(previous) ||
			node.content?.$type !== 'page.atmo.content#embed'
		)
			return 'This card changed. Choose it again.';
		const text = input.trim();
		const source = musicSource(text.includes('://') ? text : `https://${text}`, elements);
		if (!source) return 'Enter a song, album or playlist link.';
		const { element, settings } = source;
		const kind = cardKind(at.parent);
		if (!fits(kind === 'card' || kind === 'split' ? 'grid' : kind, element))
			return 'This player does not fit here.';
		const patch = element.type.write(settings, {
			did: this.did,
			page: this.page.key ?? this.open,
			node: node.id
		});
		if ('error' in patch) return patch.error;
		if (patch.content?.$type !== 'page.atmo.content#embed') return 'Could not change music.';
		if (patch.content.uri === node.content.uri && patch.content.provider === node.content.provider)
			return;
		// The embed title describes the old source. The authored caption lives on the node.
		const content = { ...node.content };
		delete content.title;
		let next: PageNode = { ...node, content: { ...content, ...patch.content } };
		const look = explicitLook(node.style);
		if (
			look !== undefined &&
			!eligibleLooks(element.type.cardType, settings.href).some((choice) => choice.id === look)
		)
			next = withLook(next, element.type.cardType);
		const result = this.core.run('replaceNode', {
			page: this.open,
			node: next,
			tasks: tasksOf(this.doc, this.page, everyId([node]))
		});
		return 'error' in result ? result.error.message : undefined;
	}

	/** New settings for an element; typing joins one undo step per element. */
	editCard(node: PageNode, settings: CardSettings) {
		if (articleStyle(node)) return editArticle(this, node, settings);
		if (eventSnapshot(node)) {
			if (this.find(node.id)?.node !== node || this.preview)
				return 'This event changed. Choose it again.';
			const patch = writePageEvent(
				node,
				tasksOf(this.doc, this.page, everyId([node])),
				this.page.key ?? this.open,
				settings,
				this.eventCovers
			);
			if ('error' in patch) return patch.error;
			const result = this.core.run('replaceNode', { page: this.open, ...patch });
			return 'error' in result ? result.error.message : undefined;
		}
		// Reading a drawing yields an image, not its strokes. A settings diff can't
		// recreate the old upload to remove it. Swap the blob and its task together.
		const drawing = typeof settings.strokesJson === 'string' ? this.typeOf(node) : undefined;
		if (drawing?.cardType === 'draw') {
			if (node.content?.$type !== 'page.atmo.content#image' || this.find(node.id)?.node !== node)
				return 'This drawing changed. Choose it again.';
			const patch = drawing.write(settings, {
				did: this.did,
				page: this.page.key ?? this.open,
				node: node.id
			});
			if ('error' in patch) return patch.error;
			if (patch.content?.$type !== 'page.atmo.content#image' || !patch.tasks?.length)
				return 'Could not replace the drawing.';
			const tasks = tasksOf(this.doc, this.page, everyId([node])).filter(
				(task) =>
					task.node !== node.id ||
					!('field' in task) ||
					(task.field !== 'content.image' && task.field !== 'content')
			);
			const result = this.core.run('replaceNode', {
				page: this.open,
				node: { ...node, content: { ...node.content, ...patch.content } },
				tasks: [...tasks, ...patch.tasks]
			});
			return 'error' in result ? result.error.message : undefined;
		}
		// The card writer stores web addresses only. A page of this site is written through a
		// stand-in address and then set on the link, in the same undo step.
		const target = isPageLink(this.did, settings.href) ? settings.href : undefined;
		const stored = isPageLink(this.did, obj(node.content).uri);
		if (!target && !stored) return this.#editCard(node, settings);
		const tx = this.core.transaction({ key: `card:${node.id}` });
		let current = node;
		if (stored) {
			const result = tx.run('replaceNode', {
				page: this.open,
				node: {
					...node,
					content: { ...obj(node.content), uri: PAGE_STAND_IN }
				} as unknown as PageNode,
				tasks: tasksOf(this.doc, this.page, everyId([node]))
			});
			if ('error' in result) {
				tx.cancel();
				return result.error.message;
			}
			current = this.find(node.id)?.node ?? node;
		}
		const error = this.#editCard(
			current,
			target ? { ...settings, href: PAGE_STAND_IN } : settings,
			tx
		);
		if (error) {
			tx.cancel();
			return error;
		}
		const written = this.find(node.id)?.node;
		if (target && written?.content?.$type === 'page.atmo.content#link') {
			const result = tx.run('replaceNode', {
				page: this.open,
				node: { ...written, content: { ...written.content, uri: target } } as PageNode,
				tasks: tasksOf(this.doc, this.page, everyId([written]))
			});
			if ('error' in result) {
				tx.cancel();
				return result.error.message;
			}
		}
		tx.commit();
	}
	#editCard(
		node: PageNode,
		settings: CardSettings,
		outer?: ReturnType<CorePageEditor['transaction']>
	) {
		if (
			['link', 'button'].includes(this.typeOf(node)?.cardType ?? '') &&
			!toUri(settings.href) &&
			!appLinkUri(settings.href)
		)
			return 'Enter a valid link.';
		const map = this.typeOf(node)?.cardType === 'mapLocation';
		// An outer transaction commits for this edit, or cancels it.
		const tx = outer
			? { run: outer.run, commit() {}, cancel() {} }
			: this.core.transaction(map ? {} : { key: `card:${node.id}` });
		// A picker result is only valid for the revision it was opened on. Let Kit
		// validate and patch the location before checking the camera against it.
		if (map) {
			if (this.find(node.id)?.node !== node) return 'This map changed. Choose it again.';
			const { mapCapture: _capture, ...pin } = settings;
			const edited = tx.run('editCard', { page: this.open, node: node.id, settings: pin });
			if ('error' in edited) {
				tx.cancel();
				return edited.error.message;
			}
			let next = this.find(node.id)!.node;
			if ('look' in pin && (pin.look === undefined || typeof pin.look === 'string'))
				next = withLook(next, 'mapLocation', pin.look);
			const result = tx.run('replaceNode', {
				page: this.open,
				...this.#withSnapshot(next, tasksOf(this.doc, this.page, everyId([next])), settings)
			});
			if ('error' in result) {
				tx.cancel();
				return result.error.message;
			}
			tx.commit();
			return;
		}
		// The generic card writer rebuilds the link. Patch only the edited fields so
		// imported icon files, colours, descriptions and foreign metadata survive.
		if (
			this.typeOf(node)?.type === 'bigsocial' &&
			node.content?.$type === 'page.atmo.content#link' &&
			node.presentation?.$type === 'page.atmo.presentation#icon'
		) {
			const content = { ...node.content },
				presentation = { ...node.presentation };
			if ('href' in settings && settings.href !== content.uri) {
				const href = toUri(settings.href);
				const profile = href && bigSocialSettings(href);
				if (!profile) return 'Enter a supported profile URL.';
				content.uri = profile.href as `${string}:${string}`;
				presentation.platform = profile.platform;
			}
			if ('title' in settings) {
				if (settings.title) content.title = String(settings.title);
				else delete content.title;
			}
			const result = tx.run('replaceNode', {
				page: this.open,
				node: { ...node, content, presentation },
				tasks: tasksOf(this.doc, this.page, everyId([node]))
			});
			tx.commit();
			return 'error' in result ? result.error.message : undefined;
		}
		// Kit's button editor owns title and URI only. Keep the optional link description
		// in the same history transaction, without replacing the rest of the link.
		if (
			this.typeOf(node)?.type === 'button' &&
			node.content?.$type === 'page.atmo.content#link' &&
			'description' in settings &&
			node.content.description !== settings.description
		) {
			const content = { ...node.content };
			if (settings.description) content.description = String(settings.description);
			else delete content.description;
			const result = tx.run('replaceNode', {
				page: this.open,
				node: { ...node, content },
				tasks: tasksOf(this.doc, this.page, everyId([node]))
			});
			if ('error' in result) return result.error.message;
		}
		// A local image keeps its temporary self-link until publish. Its alt text lives
		// on the upload task, not on a blob that has not been written yet.
		if (
			this.typeOf(node)?.cardType === 'image' &&
			node.content?.$type === 'page.atmo.content#link'
		) {
			const tasks = tasksOf(this.doc, this.page, everyId([node]));
			const pending = tasks.find((t) => t.kind === 'uploadImage' && t.field === 'content.image');
			if (pending?.kind === 'uploadImage' && pending.url.startsWith('blob:')) {
				const uri = toUri(settings.href) ?? pending.url;
				const result = tx.run('replaceNode', {
					page: this.open,
					node: { ...node, content: { ...node.content, uri: uri as `${string}:${string}` } },
					tasks: tasks.map((t) =>
						t === pending ? { ...pending, alt: String(settings.alt ?? '') } : t
					)
				});
				tx.commit();
				return 'error' in result ? result.error.message : undefined;
			}
		}
		if (
			this.typeOf(node)?.type === 'link' &&
			obj(node.style).imageFrame &&
			settings.image !== this.settingsOf(node).image &&
			(!settings.image || typeof settings.image === 'string')
		) {
			tx.run('replaceNode', {
				page: this.open,
				node: withFrame(node, { ...centered, ratio: 'original' }),
				tasks: tasksOf(this.doc, this.page, everyId([node]))
			});
		}
		const outcome = tx.run('editCard', { page: this.open, node: node.id, settings });
		tx.commit();
		return 'error' in outcome ? outcome.error.message : undefined;
	}
	settingsOf(node: PageNode): CardSettings {
		if (articleStyle(node)) return readArticle(node, this.pageTasks);
		if (isSocialGroup(node)) return {};
		const type = this.typeOf(node);
		if (!type) return {};
		const context = { did: this.did, tasks: this.pageTasks };
		const snapshot = eventSnapshot(node);
		if (snapshot) {
			const task = context.tasks.find(
				(t) => t.kind === 'uploadImage' && t.node === node.id && t.field === coverField
			);
			return { ...snapshot, pendingCover: task?.kind === 'uploadImage' ? task.url : undefined };
		}
		const plyr = obj(node.content).provider === 'plyrfm' && canonicalPlyr(obj(node.content).uri);
		if (plyr) return { href: plyr.href };
		const song = storedSong(obj(node.content));
		if (song) return song.settings;
		const data = type.read(node, context as never);
		if (type.type === 'button' && node.content?.$type === 'page.atmo.content#link')
			return { ...data, description: node.content.description };
		// The image presentation hides the link icon and description. Keep them
		// through edits so switching back to a normal link restores both.
		if (
			type.type === 'link' &&
			data.showBackgroundImage &&
			node.content?.$type === 'page.atmo.content#link'
		) {
			const task = context.tasks.find(
				(t) => t.kind === 'uploadImage' && t.node === node.id && t.field === 'content.icon'
			);
			return {
				...data,
				description: node.content.description,
				favicon: node.content.icon?.image ?? (task?.kind === 'uploadImage' ? task.url : undefined)
			};
		}
		return data;
	}
	/**
	 * A card's colour, as the current editors set it: `base`, `accent`, `transparent` (none), or a
	 * palette name (an accent surface of that colour). Stored by the kit's `writeColor` rule
	 * (`style.surface` and `style.color`), written through `setStyle`.
	 */
	setCardColor(node: PageNode, color: string) {
		const next = { ...node, style: { ...obj(node.style) } } as Data;
		writeColor(next, color);
		const style = obj(next.style);
		// Kit's setStyle inverse replaces a node without its pending uploads.
		const tasks = tasksOf(this.doc, this.page, everyId([node]));
		if (tasks.length) {
			this.core.run('replaceNode', {
				page: this.open,
				node: next as PageNode,
				tasks
			});
			return;
		}
		this.core.run('setStyle', {
			page: this.open,
			node: node.id,
			style: {
				surface: (style.surface as string | undefined) ?? null,
				color: (style.color as never) ?? null
			}
		});
	}
	/** A card's caption (`label`); typing joins one undo step. */
	setLabel(node: PageNode, label: string) {
		const tx = this.core.transaction({ key: `label:${node.id}` });
		const tasks = tasksOf(this.doc, this.page, everyId([node]));
		if (tasks.length) {
			const next = { ...node };
			if (label.trim()) next.label = Array.from(label).slice(0, 300).join('');
			else delete next.label;
			tx.run('replaceNode', { page: this.open, node: next, tasks });
			tx.commit();
			return;
		}
		tx.run('setStyle', {
			page: this.open,
			node: node.id,
			style: {},
			label: label.trim() ? label : null
		});
		tx.commit();
	}
	remove(id: string) {
		const at = this.find(id);
		const name = at ? this.nameOf(at.node) : 'Element';
		// The only card of a Card section takes the section along: no empty leftover.
		if (at?.parent && at.path.length === 2 && kindOf(at.parent) === 'card') {
			if (at.parent.children?.length === 1) id = at.parent.id;
		}
		if (at?.parent && at.path.length === 2 && isCanvas(at.parent)) {
			// The card and its place on the canvas go together.
			const result = this.core.run('replaceNode', withoutCanvasCard(this, at.parent, at.node));
			if ('error' in result) return this.say(result.error.message);
			this.select(null);
			this.say(`${name} deleted`, { label: 'Undo', run: () => this.undo() });
			return;
		}
		const photo = photoFor(this, id);
		const tx = this.core.transaction();
		// The cards under a deleted Grid card rise into its place, in the same undo step.
		const rise = at?.parent && at.path.length === 2 && at.node.id === id ? closeGap(at) : [];
		if (
			'error' in tx.run('removeNode', { page: this.open, node: id }) ||
			(photo && 'error' in tx.run('removeNode', { page: this.open, node: photo.id })) ||
			rise.some((cells) => 'error' in tx.run('setCells', { page: this.open, ...cells }))
		) {
			tx.cancel();
			return;
		}
		tx.commit();
		this.select(null);
		this.say(`${name} deleted`, { label: 'Undo', run: () => this.undo() });
	}
	setCell(id: string, cell: Cell, tx?: ReturnType<CorePageEditor['transaction']>) {
		const arrangement = this.gridArrangement(this.find(id)?.parent);
		const args = { page: this.open, node: id, arrangement, cell };
		return tx ? tx.run('setCell', args) : this.core.run('setCell', args);
	}
	resize(node: PageNode, width: number, height: number) {
		const cell = cellOf(node, this.gridArrangement(this.find(node.id)?.parent));
		this.setCell(node.id, { ...cell, width, height, x: Math.min(cell.x, 8 - width) });
	}
	/** A move or resize without dragging (the arrow keys); quick steps join one undo step. */
	place(node: PageNode, cell: Cell) {
		const tx = this.core.transaction({ key: `nudge:${node.id}` });
		this.setCell(node.id, cell, tx);
		tx.commit();
	}
	/** Moves a row of a links column (or any child) by `by`. */
	moveChild(node: PageNode, by: number) {
		const where = this.find(node.id);
		if (!where?.parent) return;
		const kind = cardKind(where.parent);
		const entry = elementFor(this.typeOf(node));
		// Pre-existing large icons in Lists can still be reordered in place.
		if (!fits(kind, entry) && !(kind === 'links' && entry?.type.type === 'bigsocial')) return;
		const index = where.index + by;
		if (index < 0 || index >= (where.parent.children?.length ?? 0)) return;
		this.core.run('moveNode', { page: this.open, node: node.id, parent: where.parent.id, index });
	}

	// --- Sections ----------------------------------------------------------------------------

	setSectionLook(section: PageNode, patch: SectionLook) {
		const current = this.find(section.id);
		if (!current || current.parent || kindOf(current.node) === 'profile') return;
		const keyed = 'name' in patch ? 'name' : 'color' in patch ? 'color' : null;
		const tx = this.core.transaction(
			keyed ? { key: `look:${this.open}:${section.id}:${keyed}` } : {}
		);
		// Only repainting retires a Split's old inset fill, in the same Undo step.
		const panel = splitPanel(current.node);
		let node = current.node;
		if (panel && ('surface' in patch || 'texture' in patch || 'color' in patch)) {
			node = patchBlock(node, { tone: undefined });
			patch = { surface: sectionLook(node).surface ?? panel, ...patch };
		}
		const result = tx.run('replaceNode', {
			page: this.open,
			node: withSectionLook(node, patch),
			tasks: tasksOf(this.doc, this.page, everyId([current.node]))
		});
		tx.commit();
		if ('error' in result) this.say(result.error.message);
	}

	/** Where each Canvas section's editor is looking: new cards go there. Not state. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- read on Add only, never drawn
	canvasCenter = new Map<string, { x: number; y: number; scale?: number }>();
	/** A Canvas section's surface or opening view, as one undo step. Cards and drawings stay. */
	setCanvasOptions(section: PageNode, options: CanvasOptions) {
		const current = this.find(section.id)?.node;
		if (!current || !isCanvas(current)) return;
		const state = readCanvas(current);
		const result = this.core.run('replaceNode', {
			page: this.open,
			node: withCanvas(
				current,
				writeCanvas(
					(current.style as Record<string, unknown> | undefined)?.canvas,
					state.scene,
					options,
					state.kept
				)
			),
			tasks: tasksOf(this.doc, this.page, everyId([current]))
		});
		if ('error' in result) this.say(result.error.message);
	}

	/** Shows a Cards grid as an endless board, or as the grid again. Its cards stay as they are. */
	setBoard(section: PageNode, on: boolean) {
		const current = this.find(section.id);
		if (!current || current.parent || kindOf(current.node) !== 'grid') return;
		const result = this.core.run('replaceNode', {
			page: this.open,
			node: withBoard(current.node, on),
			tasks: tasksOf(this.doc, this.page, everyId([current.node]))
		});
		if ('error' in result) this.say(result.error.message);
	}

	/** A copy stays on this page. A move goes to another page, where even `grid` may already exist. */
	transferSection(section: PageNode, destination?: StoredPage) {
		const from = this.find(section.id);
		const target = destination
			? this.pages.find((page) => page.rkey === destination.rkey)
			: this.page;
		if (
			!target ||
			!from ||
			from.parent ||
			!this.content.includes(from.node) ||
			(destination && target === this.page)
		)
			return;
		const taken = everyId(sectionsOf(target));
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- temporary id translation, not UI state
		const ids = new Map<string, string>();
		function copy(node: PageNode): PageNode {
			let id = node.id;
			for (let n = 2; taken.has(id); n++) id = `${node.id.slice(0, 54)}-${n}`;
			taken.add(id);
			ids.set(node.id, id);
			return { ...node, id, ...(node.children && { children: node.children.map(copy) }) };
		}
		const copied = copy(from.node);
		// A Canvas's placements name its cards by id: they follow the new ids.
		const node = isCanvas(copied) ? remapRefs(copied, ids) : copied;
		const photo = photoFor(this, section.id);
		const background = photo && stylePhoto(copy(photo), { target: node.id });
		const copiedTasks = (source: PageNode) =>
			tasksOf(this.doc, this.page, everyId([source])).map((task) =>
				task.kind === 'reuploadIcon' ? task : { ...task, node: ids.get(task.node) ?? task.node }
			);
		const tx = this.core.transaction();
		const insert = tx.run('insertNode', {
			page: target.rkey,
			node,
			tasks: copiedTasks(from.node),
			...(!destination && { index: from.index + 1 })
		});
		if (
			'error' in insert ||
			(photo &&
				background &&
				'error' in
					tx.run('insertNode', {
						page: target.rkey,
						node: background,
						tasks: copiedTasks(photo)
					})) ||
			(destination &&
				photo &&
				'error' in tx.run('removeNode', { page: this.open, node: photo.id })) ||
			(destination && 'error' in tx.run('removeNode', { page: this.open, node: section.id }))
		) {
			tx.cancel();
			this.say('Could not transfer this section.');
			return;
		}
		tx.commit();
		this.select(null);
		this.currentId = destination ? null : node.id;
		this.say(destination ? `Moved to ${this.pageTitle(target)}` : 'Section duplicated', {
			label: 'Undo',
			run: () => this.undo()
		});
		return node.id;
	}

	/** Patch display options on the current section, preserving children, tasks and other apps' fields. */
	setBlock(section: PageNode, patch: BlockOptions, key?: string) {
		const current = this.find(section.id)?.node;
		if (!current || current.preset !== section.preset) return false;
		if (
			kindOf(current) === 'gallery' &&
			'layout' in patch &&
			(current !== section || !this.canChangeLayout(current, 'gallery', preferences(patch).layout))
		)
			return false;
		return this.replaceBlock(patchBlock(current, patch), undefined, key);
	}
	/** A compound content edit is one command, including all pending uploads in this subtree. */
	replaceBlock(next: PageNode, tasks?: PageTask[], key?: string) {
		const current = this.find(next.id);
		if (!current || current.parent || current.node.preset !== next.preset || !isBlock(kindOf(next)))
			return false;
		const args = {
			page: this.open,
			node: next,
			tasks: tasks ?? tasksOf(this.doc, this.page, everyId([next]))
		};
		const tx = key ? this.core.transaction({ key: `block:${next.id}:${key}` }) : undefined;
		const result = tx ? tx.run('replaceNode', args) : this.core.run('replaceNode', args);
		tx?.commit();
		if ('error' in result) this.say(result.error.message);
		return !('error' in result);
	}
	addSection(preset: 'grid' | 'links' | 'text', kind: SectionKind = preset) {
		if (!this.validAdd) {
			this.say(changed);
			return '';
		}
		const index = this.insertionIndex;
		const id = this.#freeSectionId(kind);
		const section = { ...blankSection(preset, id), preset: kind };
		if (isBlock(kind)) delete section.style;
		this.#runLayout(kind, {
			name: 'addSection',
			args: { page: this.open, preset, section, id, index }
		});
		this.currentId = id;
		this.select(null);
		return id;
	}
	addList(feed: Feed) {
		if (!this.validAdd) return false;
		const index = this.insertionIndex;
		const id = this.#freeSectionId('list');
		const ok = this.edit((draft) => {
			const page = draft.pages.find((entry) => entry.rkey === this.open)!;
			const node: Data & { id: string } = {
				id,
				kind: 'container',
				preset: 'list',
				layout: { $type: 'page.atmo.layout#flow' },
				style: { width: 'narrow' }
			};
			Object.assign(node, withFeed(node as PageNode, feed));
			const sections = Array.isArray(page.value.sections) ? (page.value.sections as Data[]) : [];
			sections.splice(index, 0, node);
			page.value.sections = sections;
		});
		if (ok) {
			this.currentId = id;
			this.select(null);
		}
		return ok;
	}
	// Keep legacy cards untouched until the author explicitly saves a live feed.
	cardFeed(node: PageNode) {
		const configured = configuredFeed(node);
		if (configured || !node.generatedChildren || obj(node.style).feed !== undefined)
			return configured;
		const type = this.typeOf(node)?.cardType;
		if (type === 'publicationList' || type === 'upcomingEvents') {
			const input = node.inputs?.find((i) => i.name === node.generatedChildren?.input);
			if (!input || obj(input.source).repo || node.generatedChildren.maxItems) return;
			return newFeed(type === 'publicationList' ? 'blog' : 'events');
		}
	}
	feedDraft = $state.raw<{ feed: Feed; node?: PageNode; section: boolean; profile?: string }>();
	openFeed(feed: Feed, node?: PageNode, section = false, profile?: string) {
		this.settingsOpen = false;
		// An existing list is edited where it is; only a new one goes through the form.
		if (node && this.find(node.id)) {
			this.feedDraft = undefined;
			this.select(node.id, true);
			return;
		}
		this.feedDraft = { feed, node, section, profile };
	}
	addFeedRow(feed: Feed = { sources: [{ kind: 'posts', count: 5 }], count: 5 }) {
		return this.addNode(liveFeed, {}, { feed });
	}
	/** One history step per edit. Edits with the same `key` in quick succession (a stepper
	 * pressed several times) join one step. */
	editFeed(node: PageNode, feed: Feed, key?: string) {
		const at = this.find(node.id);
		const current = at?.node;
		if (at?.parent && cardKind(at.parent) === 'gallery' && !gallerySources(feed.sources))
			return 'Choose Tiles or Carousel to show other sources.';
		if (!current || !(readFeed(current) || this.cardFeed(current)))
			return 'This feed is no longer available.';
		try {
			const args = {
				page: this.open,
				node: withFeed(current, feed),
				tasks: tasksOf(this.doc, this.page, everyId([current]))
			};
			const tx = key ? this.core.transaction({ key: `feed:${node.id}:${key}` }) : undefined;
			const result = tx ? tx.run('replaceNode', args) : this.core.run('replaceNode', args);
			if ('error' in result) {
				tx?.cancel();
				return result.error.message;
			}
			tx?.commit();
		} catch (error) {
			return error instanceof Error ? error.message : 'Could not change the feed.';
		}
	}
	moveSection(section: PageNode, by: number) {
		const sections = this.sections;
		const content = this.content;
		const at = content.indexOf(section);
		const target = content[at + by];
		if (!target || at < 0 || !by) return;
		this.currentId = section.id;
		this.core.run('moveSection', {
			page: this.open,
			section: section.id,
			index: sections.indexOf(target)
		});
	}
	// A single Grid with the default side profile can follow the layout. Never
	// reposition a mixed page, a hidden profile or a profile the user pinned.
	#followLayout = new SvelteMap<string, boolean>();
	#runLayout(layout: SectionKind, change: CommandCall) {
		const page = this.open;
		const profile = this.profile;
		const single = this.content.length === (change.name === 'addSection' ? 0 : 1);
		if (
			!profile ||
			!single ||
			readHeader(this.page.value.theme) ||
			(layout !== 'links' && layout !== 'grid')
		)
			return this.#run([change]);
		if (!this.#followLayout.has(page)) {
			this.#followLayout.set(
				page,
				profilePosition(this.page) === 'side' &&
					(!this.content.length || kindOf(this.content[0]) === 'grid')
			);
		}
		const position = layout === 'links' ? 'top' : 'side';
		if (!this.#followLayout.get(page) || profilePosition(this.page) === position)
			return this.#run([change]);
		// Store the position in the page, in the same undo step as the layout.
		return this.#run([
			change,
			{
				name: 'replaceNode',
				args: {
					page,
					node: {
						...profile,
						presentation: {
							...obj(profile.presentation),
							$type: 'page.atmo.presentation#profile',
							position
						}
					},
					tasks: tasksOf(this.doc, this.page, everyId([profile]))
				}
			}
		]);
	}
	// Trying another layout and switching back should not rearrange a custom grid.
	#previousGrid?: { page: string; section: string; children: PageNode[] };
	canChangeLayout(
		section: PageNode,
		layout: SimpleLayout,
		presentation?: (typeof photoLayouts)[number]
	) {
		const current = kindOf(section);
		if (current === layout && !presentation) return true;
		if (section.generatedChildren || (current === 'grid' && !isEditableGrid(section))) return false;
		if (!isSimpleLayout(current) || isRetired(layout)) return false;
		// These layouts have roles (title, buttons, canvas slots) rather than interchangeable cards.
		if (current === 'collage' || current === 'hero') {
			const { pieces, sheets } = blockOptions(section);
			if (
				section.children?.length ||
				(Array.isArray(pieces) && pieces.length) ||
				(Array.isArray(sheets) && sheets.length > 1)
			)
				return false;
		}
		const destination =
			layout === 'gallery' && (presentation ?? preferences(blockOptions(section)).layout) === 'Grid'
				? 'carousel'
				: layout;
		return !section.children?.some((child) => {
			const element = elementFor(this.typeOf(child));
			return !element || !fitsCard(destination, element, child);
		});
	}
	/** Conversions preserve every child, including pending media. Never flatten a designed section. */
	setLayout(section: PageNode, layout: SimpleLayout, presentation?: (typeof photoLayouts)[number]) {
		if (
			this.find(section.id)?.node !== section ||
			!this.canChangeLayout(section, layout, presentation)
		) {
			this.say('This layout can’t show all your content. Add another layout instead.');
			return;
		}
		if (kindOf(section) === layout) {
			if (
				layout === 'gallery' &&
				presentation &&
				preferences(blockOptions(section)).layout !== presentation
			)
				this.setBlock(section, { layout: presentation });
			return;
		}
		const tasks = tasksOf(this.doc, this.page, everyId([section]));
		if (layout !== 'grid') {
			if (kindOf(section) === 'grid')
				this.#previousGrid = {
					page: this.open,
					section: section.id,
					children: section.children ?? []
				};
			const children = (section.children ?? []).map((child) => {
				const copy = { ...child };
				delete copy.placement;
				return copy;
			});
			const style = { ...obj(section.style) };
			if (layout === 'gallery' && presentation)
				style.block = { ...blockOptions(section), layout: presentation };
			if (layout === 'links') style.width = 'narrow';
			else if (kindOf(section) === 'links' && style.width === 'narrow') delete style.width;
			this.#runLayout(layout, {
				name: 'replaceNode',
				args: {
					page: this.open,
					tasks,
					node: {
						...section,
						preset: layout,
						layout: { $type: 'page.atmo.layout#flow' },
						style,
						children
					} as PageNode
				}
			});
			return;
		}
		const previous = this.#previousGrid;
		const restore =
			previous &&
			previous.page === this.open &&
			previous.section === section.id &&
			previous.children.length === section.children?.length &&
			previous.children.every((node, i) => node.placement && node.id === section.children?.[i].id);
		const items: GridItem[] = [];
		const children = (section.children ?? []).map((child, index) => {
			if (restore) return { ...child, placement: previous.children[index].placement };
			const type = this.typeOf(child);
			const item: GridItem = {
				id: child.id,
				x: 0,
				y: 0,
				w: type?.size?.wide?.default?.width ?? 4,
				h: type?.size?.wide?.default?.height ?? 2,
				mobileX: 0,
				mobileY: 0,
				mobileW: type?.size?.default?.width ?? 8,
				mobileH: type?.size?.default?.height ?? 2
			};
			setPositionOfNewItem(item, items);
			items.push(item);
			return {
				...child,
				placement: {
					$type: 'page.atmo.placement#gridCell',
					default: { x: item.mobileX, y: item.mobileY, width: item.mobileW, height: item.mobileH },
					wide: { x: item.x, y: item.y, width: item.w, height: item.h }
				}
			};
		});
		const style = { ...obj(section.style) };
		delete style.width;
		this.#runLayout(layout, {
			name: 'replaceNode',
			args: {
				page: this.open,
				tasks,
				node: {
					...section,
					preset: 'grid',
					layout: {
						$type: 'page.atmo.layout#grid',
						default: { columns: 8 },
						wide: { columns: 8 },
						rows: 'square'
					},
					...(Object.keys(style).length ? { style } : { style: undefined }),
					children
				} as PageNode
			}
		});
	}
	setWidth(section: PageNode, width: 'narrow' | 'normal') {
		this.core.run('setStyle', {
			page: this.open,
			node: section.id,
			style: { width: width === 'narrow' ? 'narrow' : null }
		});
	}
	setText(node: PageNode, text: string) {
		const content = obj(node.content);
		if (content.text === text) return;
		const tx = this.core.transaction({ key: `text:${node.id}` });
		tx.run('replaceNode', {
			page: this.open,
			node: { ...node, content: { ...content, text } } as PageNode
		});
		tx.commit();
	}

	// --- Pages -------------------------------------------------------------------------------

	addPage(title: string) {
		return addMenuPage(this, title);
	}
	defaultMenuLabel(page: StoredPage) {
		return Array.from(titleOf(this.doc, page).trim()).slice(0, 64).join('');
	}
	rename(page: StoredPage, title: string, keepMenuLabel = false) {
		const tx = this.core.transaction({ key: `title:${page.rkey}` });
		const draft = editCalls(this.doc, (doc) => {
			const target = doc.pages.find((entry) => entry.rkey === page.rkey)!;
			setTitle(target, title);
			if (keepMenuLabel) return;
			const uri = pageUri(this.doc, page.rkey);
			// Follow Kit's generated label, including its fallback for a cleared title.
			const previous = this.defaultMenuLabel(page);
			const items = navigationOf(this.doc);
			const matching = items.filter((item) => item.uri === uri && item.label === previous);
			if (!matching.length) return;
			const label = this.defaultMenuLabel({
				...page,
				value: { ...page.value, title: title.trim() }
			});
			for (const item of matching) item.label = label;
			doc.site.value.navigation = items;
		});
		for (const call of draft.calls) tx.run(call.name, call.args as never);
		tx.commit();
	}
	setPath(page: StoredPage, input: string) {
		const path = slugify(input.replace(/^\//, ''));
		if (!path || path === page.value.path) return;
		this.edit((draft) => {
			const target = draft.pages.find((entry) => entry.rkey === page.rkey)!;
			target.value.path = uniquePath(draft, path, target);
		});
	}
	setHome(page: StoredPage) {
		this.edit((draft) => setDraftHome(draft, page.rkey));
	}
	setInMenu(page: StoredPage, on: boolean) {
		this.edit((draft) => {
			const target = draft.pages.find((entry) => entry.rkey === page.rkey)!;
			if (on) startMenu(this, draft);
			toggleNavigation(draft, target, on);
		});
	}
	removePage(page: StoredPage) {
		if (page === this.home) return;
		if (this.open === page.rkey) this.openPage(this.home?.rkey ?? this.doc.pages[0].rkey);
		this.edit((draft) => void deleteDraftPage(draft, page.rkey));
		this.say(`${this.pageTitle(page)} deleted`, { label: 'Undo', run: () => this.undo() });
	}
	setProfile(page: StoredPage, position: ProfilePosition, style?: ProfileStyle) {
		this.#followLayout.set(page.rkey, false);
		this.edit((draft) => {
			const target = draft.pages.find((entry) => entry.rkey === page.rkey)!;
			const sections = Array.isArray(target.value.sections)
				? (target.value.sections as (Data & { id: string })[])
				: [];
			const at = sections.findIndex(
				(node) => obj(node.content).$type === 'page.atmo.content#profile'
			);
			// Hiding keeps the node, its image framing and any unknown fields intact.
			setProfileStyle(target, position === 'none' ? 'hidden' : style);
			if (position === 'none') return;
			if (at >= 0) {
				sections[at] = {
					...sections[at],
					presentation: {
						...obj(sections[at].presentation),
						$type: 'page.atmo.presentation#profile',
						position
					}
				};
			} else {
				const node = profileNode(position) as Data & { id: string };
				// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value, not state
				const taken = new Set(sections.map((entry) => entry.id));
				for (let n = 2; taken.has(node.id); n++) node.id = `profile-${n}`;
				sections.unshift(node);
			}
			target.value.sections = sections;
		});
	}
	showPicture(page: StoredPage, show: boolean) {
		this.edit((draft) => {
			const target = draft.pages.find((entry) => entry.rkey === page.rkey);
			const node = (target?.value.sections as PageNode[] | undefined)?.find(
				(section) => section.id === profileOf(page)?.id
			);
			if (!node) return;
			const style: Data = { ...node.style };
			if (show) delete style.hidePicture;
			else style.hidePicture = true;
			if (Object.keys(style).length) node.style = style;
			else delete node.style;
		});
	}
	setSharingImage(
		key: 'favicon' | 'openGraphImage',
		image?: Awaited<ReturnType<SiteIcons['add']>>
	) {
		return this.edit((draft) => {
			const site = draft.site.value;
			if (key === 'openGraphImage') {
				if (image) site.openGraphImage = { image };
				else delete site.openGraphImage;
			} else {
				const theme = { ...obj(site.theme) };
				if (image) theme.favicon = { image };
				else delete theme.favicon;
				site.theme = theme;
			}
		});
	}
	/** The share card layout (`lib/og`): a layout name, or undefined for Auto. */
	setShareCard(layout?: Layout) {
		if (layout !== undefined && !isLayout(layout)) return;
		return this.edit((draft) => {
			const site = draft.site.value;
			const theme = { ...obj(site.theme) };
			if (layout) theme.shareCard = layout;
			else delete theme.shareCard;
			site.theme = theme;
		});
	}
	setSitePicture(image?: Awaited<ReturnType<SiteIcons['add']>>) {
		return this.edit((draft) => {
			const previous = draft.site.value.icon;
			if (image)
				draft.site.value.icon = {
					...(previous && typeof previous === 'object' ? previous : {}),
					image
				};
			else delete draft.site.value.icon;
			// The picture is shared; framing belongs to each page's profile.
			// Don't carry a previous photo's zoom onto a replacement or fallback.
			for (const page of draft.pages) {
				if (!Array.isArray(page.value.sections)) continue;
				const sections = page.value.sections as PageNode[];
				const index = sections.findIndex(
					(node) => obj(node?.content).$type === 'page.atmo.content#profile'
				);
				if (index < 0) continue;
				const style = obj(sections[index].style);
				if (image && page.rkey === this.page.rkey && style.hidePicture === true) {
					delete style.hidePicture;
					if (!Object.keys(style).length) delete sections[index].style;
				}
				if (!style.imageFrame) continue;
				sections[index] = withFrame(sections[index], {
					...centered,
					ratio: 'original'
				});
			}
		});
	}
	setSiteText(field: 'name' | 'description', value: string) {
		const tx = this.core.transaction({ key: `site:${field}` });
		tx.run('setSite', { patch: { [field]: value.trim() ? value : null } });
		tx.commit();
	}
	start(kind: Starter, color = 'pink', links: string[] = []) {
		const ok = this.edit((draft) => {
			startSite(
				draft,
				isRecipe(kind) ? 'sections' : kind === 'blank' ? 'bento' : kind,
				kind === 'posts' ? TID.now() : undefined
			);
			setColor(draft, 'accent', color);
			if (isRecipe(kind)) {
				setPreset(draft, recipes[kind].preset);
				draft.pages[0].value.sections = recipeSections(kind);
			}
			if (kind === 'links' || kind === 'sections' || kind === 'bento') {
				const sections = draft.pages[0].value.sections as PageNode[];
				if (kind === 'sections') sections.push(blankSection('text', 'intro'));
				sections.push(
					blankSection(kind === 'links' ? 'links' : 'grid', kind === 'links' ? 'links' : 'grid')
				);
			}
		});
		if (!ok) return;
		this.setSeveral(kind === 'sections' || (isRecipe(kind) && recipes[kind].parts.length > 1));
		if (isRecipe(kind)) {
			this.currentId = this.content[0]?.id ?? null;
			this.select(null);
			return;
		}
		const link = elementOf('link');
		if (link) for (const href of links) this.addElement(link, { href });
		this.select(null);
		if (kind === 'multipage') this.addPage('About');
		this.open = this.home?.rkey ?? this.doc.pages[0].rkey;
	}

	// --- Look --------------------------------------------------------------------------------

	setPreset(id: Parameters<typeof setPreset>[1]) {
		this.edit((draft) => {
			setPreset(draft, id);
			// The older preset controls own the surface again. Keep colors and custom Looks.
			const theme = draft.site.value.theme as Record<string, unknown>;
			delete theme.designName;
			delete theme.designFinish;
		});
	}
	setColor(role: 'accent' | 'base', name: string) {
		this.edit((draft) => setColor(draft, role, name));
	}
	setScheme(scheme: Parameters<typeof setScheme>[1]) {
		this.edit((draft) => setScheme(draft, scheme));
	}

	// --- Publishing --------------------------------------------------------------------------

	#after(result: SaveResult, first = false) {
		// A retry can fail before its first write. Keep the warning until the whole
		// publish succeeds or the owner reloads the actual records.
		if (!result.error) this.partialPublish = false;
		else if (result.written.length || result.deleted.length) this.partialPublish = true;
		// Kit rebases edits made during the write onto the new CIDs. Never share
		// that newer preview. A partial write can also invalidate the old card.
		const pending = result.pending || this.snap.dirty;
		if (!result.error && !pending) this.publishedDetails = shareDetails(this.doc);
		else if (result.written.length || result.deleted.length) this.publishedDetails = undefined;
		if (result.error?.kind === 'conflict') {
			this.publish = 'conflict';
			return;
		}
		this.publish = 'idle';
		if (result.error) {
			if (!first || !this.unpublished)
				this.say(result.error.message, { label: 'Try again', run: () => void this.save() });
			return;
		}
		const notes = result.simplified
			.map((entry) => entry.reason)
			.filter((note, i, all) => all.indexOf(note) === i);
		const details = notes.length ? `Simplified: ${notes.join('; ')}.` : '';
		const wentLive =
			first && this.doc.site.cid && result.written.includes(`at://${this.did}/page.atmo.site/self`);
		if (wentLive) count('first_publish');
		else if (!first && this.doc.site.cid && (result.written.length || result.deleted.length))
			count('update');
		if (pending) {
			this.say(
				`${wentLive ? 'Your site is live. ' : ''}You still have unpublished changes. ${details}`.trim()
			);
			return;
		}
		if (wentLive) return { details };
		this.say(details ? `Changes published. ${details}` : 'Changes published');
	}
	async #publish(action: 'save' | 'overwrite') {
		if (this.discarding || this.draftDiscarded || this.publish === 'saving' || this.snap.saving)
			return;
		this.publish = 'saving';
		this.note = null;
		// An untouched tab can still hold discarded edits and perfectly valid live CIDs.
		// Check before Kit does any work, including Overwrite's reads and uploads.
		try {
			if (this.checkDraftGeneration && !(await this.checkDraftGeneration())) {
				this.draftDiscarded = true;
				this.publish = 'idle';
				return;
			}
		} catch {
			this.publish = 'idle';
			this.say('Couldn’t check your draft. Check browser storage and try again.');
			return;
		}
		// Kit takes its write snapshot synchronously. An accepted pin belongs in
		// that snapshot even when its optional image is still rendering.
		this.mapSnapshots.beforePublish();
		const first = action === 'save' && this.unpublished;
		return this.#after(await this.core[action](), first);
	}
	save() {
		return this.#publish('save');
	}
	overwrite() {
		return this.#publish('overwrite');
	}
	/** A brand new account gets a fresh home TID on every server load. Restore the
	 * original blank base before replay, or all its page commands target a missing page.
	 * Other new pages have their own addPage command and need no such base. */
	async restoreDrafts() {
		const drafts = await this.core.drafts.list();
		const homes = drafts.filter(
			(d) =>
				d.collection === 'page.atmo.page' &&
				d.base === null &&
				TID.validate(d.rkey) &&
				!d.calls.some((call) => call.name === 'addPage')
		);
		if (homes.length === 1 && this.blank && !this.snap.dirty && this.open !== homes[0].rkey) {
			const base = blankDocument(this.did, homes[0].rkey);
			this.core.drafts.rebase(base);
			this.core.reset(base);
		}
		return applyDrafts(drawingReplay(this.core), drafts);
	}

	/** After a conflict: keep these edits as drafts and load the other version. */
	async reload() {
		this.publish = 'saving';
		try {
			const { stale } = await reload(drawingReplay(this.core), this.core.drafts, this.#load);
			this.partialPublish = false;
			this.stale = stale;
		} catch {
			this.say('Could not load the site. Try again.');
		}
		this.publish = 'idle';
	}
	async reapply() {
		const drafts = this.stale;
		this.stale = [];
		this.reapplying = true;
		const dropped: string[] = [];
		try {
			for (const draft of drafts) {
				const result = await reapplyDraft(drawingReplay(this.core), this.core.drafts, draft);
				dropped.push(...result.dropped.map((entry) => entry.reason));
			}
		} finally {
			this.reapplying = false;
		}
		if (dropped.length) this.say(`Reapplied. ${dropped.length} edits no longer had a place.`);
	}
	async discardStale() {
		for (const draft of this.stale)
			await this.core.drafts.discard(draft.collection, draft.rkey, draft);
		this.stale = [];
	}
}
