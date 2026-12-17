<script lang="ts">
	/**
	 * The v3 page editor (spec §4.4, round-3 design), staged in Blento on the kit's headless core.
	 * The page is the editor: it is drawn as the published site draws it, with its text edited in
	 * place. One + adds elements, sections and pages; settings open next to what they set; the
	 * sidebar holds the structure. Every change is a core command (undo, drafts, save pipeline).
	 */
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import NewLink from './ui/NewLink.svelte';
	import DesignPicker from './design/Picker.svelte';
	import { applyChoice, readChoice, type Choice } from './design/catalog.ts';
	import { controlsFor } from './canvas/controls.ts';
	import { isSocialGroup } from '../page/social.ts';
	import { inheritedLook, newMapStyle } from '../page/look.ts';
	import SiteAddress from './ui/SiteAddress.svelte';
	import Account from './ui/Account.svelte';
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import { canonicalHost } from '#lib/subdomains/domains.ts';
	import { subdomainsEnabled } from '#lib/subdomains/host.ts';
	import { MediaQuery } from 'svelte/reactivity';
	import {
		Button,
		Icon,
		IconButton,
		Modal,
		ToggleGroup,
		ToggleGroupItem,
		WorkspaceSidebar,
		launchConfetti
	} from '@atmo-dev/kit';
	import {
		Eye,
		PenLine,
		Monitor,
		PanelLeft,
		Settings as Gear,
		Redo2,
		Smartphone,
		Undo2
	} from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { readFeed } from '../page/feed.ts';
	import FeedRow from './canvas/FeedRow.svelte';
	import FeedSettings from './ui/FeedSettings.svelte';
	import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
	import type { WebsiteData } from '#lib/types.ts';
	import type { Leaf as LeafView, ThemeView, ViewNode } from '#lib/page/types.ts';
	import { editorCoverLinks } from './cover-links.ts';
	import { adoptCss, editorTheme } from '#lib/atmo/theme.ts';
	import { getImage } from '#lib/helpers/images.ts';
	import { compressImage } from '#lib/atproto/image-helper.ts';
	import { SiteIcons, iconCid } from './site-icons.ts';
	import { isImageBlob } from '@atmo-dev/kit/page';
	import { siteImage, type SiteImage } from '../page/site-images.ts';
	import { getName } from '#lib/helpers/website.ts';
	import ContextProvider from '#lib/website/view/ContextProvider.svelte';
	import Head from '#lib/website/view/Head.svelte';
	import MadeWithBlento from '#lib/website/view/MadeWithBlento.svelte';
	import ImageViewerProvider from '#lib/components/image-viewer/ImageViewerProvider.svelte';
	import Section from '#lib/atmo/view/Section.svelte';
	import { setIsCoarse, setIsMobile, setIsRealMobile } from '#lib/website/data/context.ts';
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import type { CreationModalComponentProps } from '#lib/cards/types.ts';
	import type { Item } from '#lib/types.ts';
	import type { Component } from 'svelte';
	import { leafOf, repositoryPreviews } from './bridge.ts';
	import { loadStored } from './reload.ts';
	import { kindOf, openEditor, unlabelCalls, type Cell } from './document.ts';
	import { EditorState, type AddKind } from './editor.svelte.ts';
	import { canvasClipboard } from './compose-clipboard.ts';
	import { cardOf } from './compose.ts';
	import CardTransfer from './ui/CardTransfer.svelte';
	import { mediaTransfer } from './compose-drag.ts';
	import { blentoHost, resolveHandleTask } from './host.ts';
	import type { PageView } from './load.server.ts';
	import { previewPage } from './preview.remote.ts';
	import { myGalleries } from './grain.remote.ts';
	import GrainPicker from './ui/GrainPicker.svelte';
	import { elementOf, type Element } from './registry.ts';
	import AddButton from './ui/AddButton.svelte';
	import Chooser from './ui/Chooser.svelte';
	import FirstPage from './ui/FirstPage.svelte';
	import LayoutGift from './ui/LayoutGift.svelte';
	import GuestDraft from './ui/GuestDraft.svelte';
	import Guide from './ui/Guide.svelte';
	import { importTrial, readTrial, type Trial, type TrialWriter } from './guest.ts';
	import MarkdownField from './ui/MarkdownField.svelte';
	import Settings from './ui/Settings.svelte';
	import Sheet from './ui/Sheet.svelte';
	import Sidebar from './ui/Sidebar.svelte';
	import SiteSettings from './ui/SiteSettings.svelte';
	import Grid from './canvas/Grid.svelte';
	import Profile from './canvas/Profile.svelte';
	import HeaderTools from './canvas/HeaderTools.svelte';
	import HeaderLinks from './canvas/HeaderLinks.svelte';
	import Header from '#lib/atmo/view/Header.svelte';
	import { headerSlots, readHeader } from '#lib/page/header.ts';
	import Preview from './canvas/Preview.svelte';
	import SectionHandle from './canvas/SectionHandle.svelte';
	import { sectionMotion } from './canvas/section-motion.ts';
	import SectionFrame from '#lib/atmo/view/SectionFrame.svelte';
	import PhotoPaper from '#lib/atmo/view/PhotoPaper.svelte';
	import InlineCrop from './canvas/InlineCrop.svelte';
	import { isSectionPhoto, photoViews } from '../page/section-photo.ts';
	import { sectionLook, publicLook } from '../page/section-look.ts';
	import { sections } from '../page/sections.ts';
	import { blockOptions, isBlock } from '../page/blocks.ts';
	import { cardSlot } from '../page/card.ts';
	import { blockEditor } from '../page-blocks/editor.ts';
	import { setLibrary } from '../page-blocks/stickers/picker.ts';
	import { library, type Pin } from '../page-blocks/stickers/records.ts';
	import StickerPicker from '../page-blocks/stickers/Picker.svelte';
	import Artwork from '../page-blocks/stickers/Artwork.svelte';
	import { accepts } from '../page-blocks/media/upload.ts';
	import { isSticker, stickerViews, type Point } from '../page/stickers.ts';
	import { dragSticker } from './canvas/sticker-drag.ts';
	import { addSticker } from './stickers.ts';
	import PageStickers from './canvas/PageStickers.svelte';
	import StickerLayer from '#lib/atmo/view/StickerLayer.svelte';
	import { getCDNImageBlobUrl } from '#lib/atproto/methods.ts';

	// Card containers share Grid's props and editText handle. Resolve the registry's canvas here,
	// not in the published bundle.
	const canvases = import.meta.glob<typeof Grid>('./canvas/*.svelte', {
		eager: true,
		import: 'default'
	});

	let {
		data,
		v3,
		contentFirst = false,
		dress = (view) => view
	}: {
		/** Start with content tools only; Advanced stays local to this editor instance. */
		contentFirst?: boolean;
		data: WebsiteData & { canonicalUrl?: string; authDid?: string | null };
		v3: {
			doc: PageDocument;
			views: Record<string, PageView>;
			pds?: string;
			guest?: {
				failed: boolean;
				siteFiles?: ArrayBuffer[];
				writer: TrialWriter;
				/** Install local navigation for a multi-page demo, before rendering its sections. */
				setupNavigation?: (ed: EditorState) => void;
			};
			write: boolean;
			base: string;
		};
		/** Adds to the page's look, from the theme that is shown: stored, or being tried in Design. */
		dress?: (view: ThemeView, site: unknown, page: unknown) => ThemeView;
	} = $props();

	// svelte-ignore state_referenced_locally
	const initial = v3.doc;
	const icons = new SiteIcons();
	let draftConflict = $state(false);
	// svelte-ignore state_referenced_locally
	const host = blentoHost({
		icons,
		onDraftConflict: () => (draftConflict = true),
		blankSite: initial.origin === 'blank',
		viewer: data.authDid ? { did: data.authDid } : null,
		write: v3.write,
		pds: v3.pds,
		...(initial.origin === 'legacy' ? { legacy: async () => initial } : {})
	});
	const guest = untrack(() => v3.guest);
	setLibrary(() =>
		!guest && host.viewer?.did === initial.did
			? library(
					initial.did,
					host.repo,
					(did, cid) =>
						getCDNImageBlobUrl({ did, blob: { $type: 'blob', ref: { $link: cid } } }) ?? ''
				)
			: undefined
	);
	if (guest) delete host.drafts;
	else icons.attach(host.repo);
	onMount(() => () => icons.dispose());
	let trial = $state.raw<Trial>();
	let publishOpen = $state(false);
	const owner = $derived(
		!guest && data.authDid === initial.did && host.viewer?.did === initial.did
	);
	const addresses = $derived(owner && v3.write && subdomainsEnabled());
	let accountOpen = $state(false);
	let leaving = $state(false);
	let addressOpen = $state(false);
	let offerAddress = $state(false);
	let helpOpen = $state(false);
	let previewed = $state(false);
	let styled = $state(false);
	let publishButton = $state<HTMLButtonElement | null>(null);
	let restored = $state(false);
	/** The records as stored now, for Reload after a conflict. */
	const load = () => loadStored(host, initial);
	const ed = new EditorState(
		openEditor(host, initial, { save: { resolveHandle: resolveHandleTask } }),
		load,
		untrack(() => contentFirst)
	);
	editorCoverLinks(ed);
	guest?.setupNavigation?.(ed);
	if (!guest && host.viewer?.did === initial.did)
		ed.grainGalleries = () => myGalleries(initial.did);
	if (!guest && host.viewer?.did === initial.did)
		ed.publications = async () => {
			const records = await host.repo.listRecords(initial.did, 'site.standard.publication', {
				limit: 100
			});
			return records.flatMap(({ uri, value }) => {
				if (!uri.startsWith(`at://${initial.did}/site.standard.publication/`)) return [];
				const name = (value as { name?: unknown })?.name;
				return [{ uri, name: typeof name === 'string' && name.trim() ? name : uri }];
			});
		};

	// Draft canonical URLs can be unconnected, or resurrected by Undo after a release.
	// Use the server's verified address until a registration actually changes.
	const actor = $derived(
		data.handle && data.handle !== 'handle.invalid' ? data.handle : initial.did
	);
	const fallbackAddress = $derived(`${PUBLIC_DOMAIN || 'https://atmo.page'}/${actor}`);
	let registered = $state<string | null>();
	const publicAddress = $derived(
		(registered === undefined ? data.canonicalUrl : registered) || fallbackAddress
	);

	// --- How the published site draws the pages ------------------------------------------------

	// svelte-ignore state_referenced_locally
	let views = $state.raw<Record<string, PageView>>(v3.views);
	let view = $derived(views[ed.open] ?? views[ed.home?.rkey ?? ''] ?? Object.values(views)[0]);
	let site: WebsiteData = $derived(view?.data ?? data);
	// ContextProvider captures additionalData once. Follow the active page's refreshed
	// previews without falling back to another page's same-id source.
	const previewSite: WebsiteData = $derived({
		...site,
		additionalData: {
			...site.additionalData,
			get githubContributors() {
				return views[ed.open]?.data.additionalData?.githubContributors;
			},
			get 'grain-gallery'() {
				return views[ed.open]?.data.additionalData?.['grain-gallery'];
			}
		}
	});
	/** What the server read for each leaf (list entries, documents), by node id. */
	let published = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value, not state
		const out = new Map<string, LeafView>();
		const walk = (nodes: ViewNode[]) => {
			for (const node of nodes) {
				if (node.type === 'leaf') out.set(node.id, node);
				else if (node.type !== 'profile') walk(node.children);
			}
		};
		walk(views[ed.open]?.atmo.sections ?? []);
		return out;
	});
	let leaves = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value, not state
		const out = new Map<string, LeafView | null>();
		// Node ids (including individual social links) are scoped to a page.
		const doc = {
			...ed.doc,
			tasks: ed.pageTasks
		};
		const walk = (nodes: PageNode[]) => {
			for (const node of nodes) {
				if (
					Array.isArray(node.children) &&
					!node.generatedChildren &&
					!isSocialGroup(node) &&
					kindOf(node) !== 'other'
				) {
					walk(node.children as PageNode[]);
					continue;
				}
				out.set(
					node.id,
					leafOf(node, doc, published.get(node.id), v3.pds, !!guest, ed.page.value.theme, lookTheme)
				);
			}
		};
		walk(ed.sections);
		return out;
	});
	let stickers = $derived(stickerViews(ed.sections, (node) => leaves.get(node.id) ?? null));
	const photos = $derived(photoViews(ed.sections, (node) => leaves.get(node.id) ?? null));
	let pageRoot = $state<HTMLDivElement>();
	ed.beforeSectionMove = () => sectionMotion(pageRoot, ed.zoom);
	let stickerFile = $state<HTMLInputElement>();
	let stickerPage = '';
	let cancelLift: (() => void) | undefined;
	onDestroy(() => cancelLift?.());
	function liftSticker(
		event: PointerEvent,
		image: HTMLImageElement,
		resolve: (accept: (source: File | Pin) => void) => void
	) {
		if (!pageRoot || ed.preview || stickerPage !== ed.open || cancelLift) return;
		const page = ed.open,
			arrangement = ed.arrangement;
		cancelLift = dragSticker(event, image, pageRoot, arrangement === 'wide' ? 128 : 92, (at) => {
			cancelLift = undefined;
			if (at)
				resolve((source) => {
					if (page === ed.open && arrangement === ed.arrangement) placeSticker(source, at);
				});
		});
		adding = null;
	}
	function placeSticker(source: File | Pin, at?: Point) {
		if (ed.open !== stickerPage || !pageRoot || ed.preview) return;
		const rect = pageRoot.getBoundingClientRect();
		const y = (Math.max(rect.top, 56) + Math.min(rect.bottom, window.innerHeight)) / 2 - rect.top;
		const id = addSticker(ed, source, at?.y ?? y, at?.x);
		if (id) {
			added = adding === 'sticker';
			adding = null;
			void tick().then(focusAdded);
		}
	}
	// Card data for what was added or changed here: the page drawn again on the server, a moment
	// after the last change of a card's settings or a list's source.
	function sourceShape(node: PageNode): unknown {
		return [
			node.id,
			node.inputs,
			node.generatedChildren,
			node.content,
			(node.style as Record<string, unknown> | undefined)?.feed,
			// Only sourced rows require a server refresh. In particular, typing
			// in an ordinary child must not re-request every feed on the page.
			node.children
				?.filter(
					(child) =>
						child.inputs ||
						child.generatedChildren ||
						(child.content?.$type === 'page.atmo.content#recordRef' &&
							child.content.uri?.includes('/social.grain.gallery/'))
				)
				.map(sourceShape)
		];
	}
	let shape = $derived(
		JSON.stringify([
			ed.open,
			repositoryPreviews(leaves.values()),
			ed.sections.filter((node) => !isSticker(node) && !isSectionPhoto(node)).map(sourceShape)
		])
	);
	let refreshing: ReturnType<typeof setTimeout> | undefined;
	let firstShape = '';
	$effect(() => {
		if (guest) return;
		const key = shape;
		if (!firstShape) {
			firstShape = key;
			return;
		}
		clearTimeout(refreshing);
		refreshing = setTimeout(() => untrack(() => refresh()), 900);
		return () => clearTimeout(refreshing);
	});
	async function refresh() {
		const rkey = ed.open;
		const requested = shape;
		try {
			const result = await previewPage({
				site: ed.doc.site.value as unknown as Record<string, unknown>,
				pages: ed.doc.pages.map((page) => ({
					rkey: page.rkey,
					value: page.value as unknown as Record<string, unknown>
				})),
				rkey,
				migrated: ed.doc.site.cid !== null,
				base: v3.base
			});
			if (requested === shape) views = { ...views, [rkey]: result as PageView };
		} catch (cause) {
			console.warn('v3 preview:', cause);
		}
	}

	// --- Theme ---------------------------------------------------------------------------------

	let original = $state.raw<Choice>();
	let audition = $state.raw<Choice>();
	let designButton = $state<HTMLButtonElement | null>(null);
	const storedTheme = $derived(ed.doc.site.value.theme);
	// Reuse the same leaf views while dragging a color. Only a different design
	// can change the three inherited Looks, never the source or the document.
	const activeDesign = $derived(audition?.design);
	const lookTheme = $derived(
		original && activeDesign && activeDesign !== original.design
			? applyChoice(storedTheme, original, { ...original, design: activeDesign })
			: storedTheme
	);
	const previewTheme = $derived(
		original && audition && audition !== original
			? applyChoice(storedTheme, original, audition)
			: storedTheme
	);
	let theme = $derived(
		dress(
			editorTheme(previewTheme, ed.page.value.theme, storedTheme),
			previewTheme,
			ed.page.value.theme
		)
	);
	let priorSidebar = false;
	function showDesign() {
		ed.select(null);
		choosing = false;
		adding = null;
		priorSidebar = sidebar;
		sidebar = false;
		phonePreview = 'phone';
		original = audition = readChoice(
			storedTheme,
			document.documentElement.classList.contains('dark')
		);
		ed.preview = true;
	}
	async function finishDesign(apply: boolean) {
		const before = original,
			next = audition;
		if (apply && before && next && next !== before) {
			ed.edit((draft) => {
				draft.site.value.theme = applyChoice(draft.site.value.theme, before, next);
			});
			styled = true;
		}
		original = audition = undefined;
		ed.preview = false;
		sidebar = priorSidebar;
		await tick();
		designButton?.focus({ preventScroll: true });
	}
	$effect(() => adoptCss(theme.css));

	// --- Screen --------------------------------------------------------------------------------

	const small = new MediaQuery('(width < 48rem)', false);
	const coarse = new MediaQuery('(pointer: coarse)', false);
	let touch = $derived(small.current || coarse.current);
	/** The arrangement edited; a screen starts with its own. */
	let choice = $state<'desktop' | 'phone' | null>(null);
	// A desktop preview on a phone must never switch the layout being edited.
	let phonePreview = $state<'desktop' | 'phone'>('phone');
	let device = $derived(
		small.current ? (ed.preview ? phonePreview : 'phone') : (choice ?? 'desktop')
	);
	let viewport = $state(0);
	const DESKTOP = 1024;
	let scaled = $derived(small.current && device === 'desktop');
	let pageHeight = $state(0);
	$effect(() => {
		ed.arrangement = device === 'phone' ? 'default' : 'wide';
		ed.zoom = scaled && viewport ? viewport / DESKTOP : 1;
	});
	setIsMobile(() => device === 'phone');
	setIsRealMobile(() => small.current);
	setIsCoarse(() => coarse.current);

	onMount(() => {
		// Section titles of cards became Heading elements on open: say so, the next publish writes it.
		if (unlabelCalls(initial).some((call) => call.name === 'insertNode'))
			ed.say('Section titles are Heading elements now. Publish to keep it.');
		if (guest) {
			try {
				icons.restore(guest.siteFiles);
			} catch {
				ed.say('Could not restore the site pictures.');
			}
			restored = true;
			return;
		}
		void ed
			.restoreDrafts()
			.then(async ({ stale }) => {
				ed.stale = stale;
				if (ed.blank && !ed.snap.dirty && !stale.length && v3.write)
					trial = await readTrial().catch(() => undefined);
			})
			.finally(() => (restored = true));
	});

	// --- Adding --------------------------------------------------------------------------------

	let sidebar = $state(false);
	let tab = $state('pages');
	let siteOpen = $state(false);
	let newLink = $state.raw<Element>();
	let filePicker = $state<HTMLInputElement>();
	function cancelPick() {
		newLink = undefined;
		ed.slot = null;
	}
	function upload(file?: File) {
		if (
			!file ||
			!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(file.type) ||
			!file.size ||
			file.size > 10_000_000
		) {
			cancelPick();
			ed.say('Choose a PNG, JPEG, GIF, WebP or SVG up to 10 MB.');
			return;
		}
		ed.addImageFile(file);
		ed.slot = null;
		void tick().then(focusAdded);
	}
	let choosing = $state(false);
	let adding = $state<AddKind | null>(null);
	let plus = $state<HTMLButtonElement | null>(null);
	let added = false;
	let target = $state.raw<{ id: string; element: HTMLElement } | null>(null);
	let anchor = $derived(target && target.id === ed.selected ? target.element : null);
	let grids = $state<
		Record<string, { editText?(id: string): void; addContent?(): void; stacked?(): boolean }>
	>({});
	function contentAction(section: PageNode) {
		const kind = kindOf(section);
		if (['grid', 'links', 'carousel', 'marquee', 'now'].includes(kind))
			return () => add('elements');
		if (kind === 'list' && readFeed(section)) return () => ed.openFeed(readFeed(section)!, section);
		if (kind === 'guestbook' && section.children?.length) return;
		if (
			[
				'gallery',
				'accordion',
				'timeline',
				'hero',
				'neighbors',
				'webring',
				'buttons',
				'stickers',
				'guestbook'
			].includes(kind)
		)
			return () => grids[section.id]?.addContent?.();
	}
	/** A type made with Blento's creation dialog (a map's place, a video's file). */
	let creating = $state<{
		element: Element;
		item: Item;
		modal: Component<CreationModalComponentProps>;
	} | null>(null);

	$effect(() => {
		const id = ed.selected;
		// The trigger can change with the panel: look again when it opens or closes.
		void ed.settingsOpen;
		if (!id) {
			target = null;
			return;
		}
		// The trigger stays mounted while its popover is open. Anchor to it, not to
		// the entire card (which can be much larger, or partly outside the viewport).
		void tick().then(() => {
			if (id !== ed.selected) return;
			const key = CSS.escape(id);
			const node = document.querySelector<HTMLElement>(`[data-node="${key}"]`);
			const trigger = ed.find(id)?.parent
				? node?.querySelector<HTMLElement>('[data-settings-button]')
				: undefined;
			const element =
				trigger ?? document.querySelector<HTMLElement>(`[data-settings="${key}"]`) ?? node;
			target = element ? { id, element } : null;
		});
	});
	let selected = $derived(ed.selectedNode);
	let selectedCard = $derived(selected && ed.find(selected.id)?.parent ? selected : undefined);
	const headerLook = $derived(readHeader(ed.page.value.theme));
	const slots = $derived(headerSlots(headerLook, ed.profileOf(ed.page), ed.menu.length));
	let side = $derived(slots.side && (!!headerLook || device === 'desktop'));

	const firstVisible = $derived(ed.content.find((node) => !sectionLook(node).hidden));
	const narrowIntro = $derived(
		firstVisible &&
			kindOf(firstVisible) === 'links' &&
			(sectionLook(firstVisible).width ?? firstVisible.style?.width) === 'narrow'
	);
	let narrow = $derived(
		(!headerLook || headerLook.layout === 'center' || slots.topProfile) &&
			ed.profile &&
			!side &&
			ed.content.some((section) => sections[kindOf(section)].view === 'flow') &&
			ed.content.every(
				(section) =>
					(ed.preview && sectionLook(section).hidden) ||
					(sectionLook(section).width ?? section.style?.width) === 'narrow'
			)
	);

	// Keep the desktop arrangement usable when the sidebar takes the canvas below 1024px.
	let column = $derived(device === 'desktop' && !narrow && !ed.preview ? 'max-w-4xl' : 'max-w-lg');

	// These layouts render no content until the author adds their first item.
	const needsItems = new Set([
		'grid',
		'links',
		'split',
		'card',
		'hero',
		'gallery',
		'carousel',
		'accordion',
		'timeline'
	]);
	let editingPosition: { page: string; y: number } | undefined;
	function changeMode(simple: boolean) {
		ed.select(null);
		ed.slot = null;
		adding = null;
		choosing = false;
		sidebar = false;
		ed.contentOnly = simple;
	}
	function togglePreview() {
		if (!ed.preview) editingPosition = { page: ed.open, y: window.scrollY };
		phonePreview = 'phone';
		ed.preview = !ed.preview;
		if (ed.preview) {
			previewed = true;
			if (
				ed.profileOf(ed.page) === 'none' &&
				(!ed.menu.length || headerLook?.layout === 'none') &&
				!stickers.length &&
				!photos.size &&
				ed.content.every(
					(section) =>
						sectionLook(section).hidden ||
						(!section.children?.length && needsItems.has(kindOf(section)))
				)
			) {
				ed.say('Empty and hidden sections don’t appear in Preview.');
			}
			ed.select(null);
			choosing = false;
			sidebar = false;
			adding = null;
			helpOpen = false;
			siteOpen = false;
		} else {
			const previous = editingPosition;
			void tick().then(() =>
				requestAnimationFrame(() => {
					if (!ed.preview && previous?.page === ed.open)
						window.scrollTo({ top: previous.y, behavior: 'instant' });
				})
			);
		}
	}
	function showSite() {
		ed.select(null);
		choosing = false;
		if (small.current) sidebar = false;
		siteOpen = true;
		styled = true;
	}
	function panel(view: string) {
		ed.select(null);
		tab = view;
		sidebar = true;
		choosing = false;
		siteOpen = false;
	}
	function guide(step: 'card' | 'style' | 'preview' | 'structure' | 'publish') {
		helpOpen = false;
		setTimeout(() => {
			if (step === 'card') add('elements');
			if (step === 'style') showSite();
			if (step === 'preview') togglePreview();
			if (step === 'structure') panel('sections');
			if (step === 'publish') {
				if (guest) publishOpen = true;
				else publishButton?.focus();
			}
		}, 100);
	}
	async function useTrial() {
		if (!trial || !ed.blank || ed.snap.dirty || ed.stale.length) return;
		const { doc, siteFiles } = trial;
		try {
			icons.restore(siteFiles);
			const draft = importTrial(doc, ed.doc);
			if (
				!ed.edit((current) => {
					current.site = draft.site;
					current.pages = draft.pages;
					current.tasks = draft.tasks;
				})
			)
				return;
			ed.openPage(ed.home?.rkey ?? ed.pages[0].rkey);
			trial = undefined;
			offerAddress = true;
		} catch {
			ed.say('Could not open this draft. It’s still in this browser.');
		}
	}
	function add(to: AddKind) {
		if (ed.contentOnly) return;
		if (to === 'elements' && !ed.canInsertCard) return panel('sections');
		if (to === 'sections' && !ed.several) return;
		if (to === 'sticker') stickerPage = ed.open;
		if (to === 'elements' || to === 'sticker') ed.select(null);
		if (small.current) sidebar = false;
		choosing = false;
		adding = to;
	}
	/** An element was picked in the chooser: added now, or after its creation dialog. */
	function pick(element: Element, settings?: Record<string, unknown>) {
		const kind = element.type.cardType;
		if (!settings && kind === 'image' && filePicker) {
			adding = null;
			filePicker.value = '';
			filePicker.click();
			return;
		}
		if (
			!settings &&
			['link', 'button', 'bigsocial', 'rssFeed', 'webtile', 'grain-gallery'].includes(kind)
		) {
			adding = null;
			newLink = element;
			return;
		}
		const definition = CardDefinitionsByType[element.type.cardType];
		if (!settings && element.needs === 'create' && definition?.creationModalComponent) {
			const item: Item = {
				id: 'new',
				x: 0,
				y: 0,
				w: 2,
				h: 2,
				mobileX: 0,
				mobileY: 0,
				mobileW: 4,
				mobileH: 4,
				cardType: element.type.cardType,
				cardData: structuredClone(element.type.create?.blank?.() ?? {})
			};
			definition.createNew?.(item);
			if (item.cardType === 'mapLocation') {
				item.cardData.defaultLook = inheritedLook(
					item.cardType,
					{
						page: ed.page.value.theme,
						site: ed.doc.site.value.theme
					},
					undefined,
					newMapStyle
				);
			}
			adding = null;
			creating = { element, item, modal: definition.creationModalComponent };
			return;
		}
		finish(element, settings);
	}
	function finish(element: Element, settings?: Record<string, unknown>) {
		const result = ed.addElement(element, settings);
		ed.slot = null;
		adding = null;
		if ('error' in result) {
			ed.say(result.error);
			return;
		}
		added = true;
		ed.settingsOpen = false;
		void tick().then(focusAdded);
	}
	/** After adding: focus what was added, and start typing into a new text. */
	function focusAdded() {
		const id = ed.selected;
		const node = id && document.querySelector<HTMLElement>(`[data-node="${id}"]`);
		if (!node) return;
		// The chooser may finish closing after focus has already arrived. Escape
		// puts focus on the card itself; don't reopen its text field in that case.
		if (node.contains(document.activeElement)) return;
		node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
		if (ed.settingsOpen) return;
		node.focus({ preventScroll: true });
		const type = ed.selectedNode && ed.typeOf(ed.selectedNode)?.type;
		if (type === 'text' || type === 'section') {
			for (const grid of Object.values(grids)) grid?.editText?.(id);
		}
	}
	/** Where focus goes when a chooser or settings close: the card, never the + it came from. */
	function closeFocus(event: Event) {
		const id = ed.selected;
		event.preventDefault();
		if (!added && !id) return plus?.focus({ preventScroll: true });
		if (added) {
			added = false;
			return void setTimeout(() => {
				// Retry only if closing the picker dropped focus. In particular, never
				// steal it back after Enter and a quick switch to the other device.
				const focus = document.activeElement;
				if (focus && focus !== document.body && focus !== plus) return;
				if (ed.selected === id && !ed.settingsOpen) focusAdded();
			}, 60);
		}
		document.querySelector<HTMLElement>(`[data-node="${id}"]`)?.focus({ preventScroll: true });
	}
	const split: import('../page-blocks/types.ts').SplitControls = {
		stacked: (id) => grids[id]?.stacked?.() ?? ed.arrangement === 'default',
		change(section, side) {
			if (small.current) sidebar = false;
			onslot(section, side);
		}
	};
	function onslot(
		section: PageNode,
		cell: Cell | import('../page/split.ts').SplitSide,
		quick?: 'text' | 'image' | 'link' | 'grain-gallery'
	) {
		if (ed.contentOnly && !quick) return;
		ed.select(null);
		ed.currentId = section.id;
		ed.slot =
			typeof cell === 'string'
				? { section: section.id, split: cell, page: ed.open, original: section }
				: { section: section.id, ...cell };
		const entry = quick && ed.fitting.find((e) => e.type.cardType === quick);
		if (entry) {
			pick(entry);
			added = false;
			return;
		}
		adding = 'elements';
	}
	// A Card section is created with its card, so cancelling the picker leaves nothing behind.
	ed.pickCard = (section) => {
		if (ed.contentOnly) return;
		ed.select(null);
		if (section) ed.currentId = section.id;
		ed.slot = cardSlot(ed.open, section);
		if (small.current) sidebar = false;
		choosing = false;
		adding = 'elements';
	};
	function onkey(event: KeyboardEvent, node: PageNode) {
		if (event.key === 'Enter' || event.key === ' ') {
			const grid = sections[kindOf(ed.find(node.id)?.parent ?? node)].view === 'grid';
			const feed = ed.cardFeed(node);
			ed.select(node.id, !feed && controlsFor(ed.typeOf(node), grid, touch).settings);
			if (feed) ed.openFeed(feed, node);
		} else if (ed.contentOnly) return true;
		else if (event.key === 'Backspace' || event.key === 'Delete') ed.remove(node.id);
		else return false;
		event.preventDefault();
		return true;
	}
	const typing = (target: EventTarget | null) =>
		!!(target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable=true]');
	let contextCard = $state<string>();
	$effect(() => {
		if (!ed.settingsOpen || ed.selected !== contextCard) contextCard = undefined;
	});
	function cardMenu(event: MouseEvent | KeyboardEvent) {
		if (
			ed.preview ||
			ed.contentOnly ||
			event.defaultPrevented ||
			typing(event.target) ||
			!(event.target instanceof Element)
		)
			return;
		const id = event.target.closest<HTMLElement>('main [data-node]')?.dataset.node;
		if (
			!id ||
			!cardOf(ed, id) ||
			event.target.closest('a, [role=slider]') ||
			window.getSelection()?.toString()
		)
			return;
		event.preventDefault();
		ed.select(id, true);
		contextCard = id;
	}
	function keydown(event: KeyboardEvent) {
		if (!restored || event.isComposing || ed.feedDraft || accountOpen || addressOpen) return;
		if (original) {
			if (event.key === 'Escape') {
				event.preventDefault();
				void finishDesign(false);
			}
			return;
		}
		const mod = event.metaKey || event.ctrlKey;
		const key = event.key.toLowerCase();
		if (ed.blank) {
			if (
				ed.snap.canRedo &&
				mod &&
				(key === 'y' || (key === 'z' && event.shiftKey)) &&
				!typing(event.target) &&
				!event.defaultPrevented
			) {
				event.preventDefault();
				ed.redo();
			}
			return;
		}
		if (ed.preview) {
			// Escape belongs to the reader first, not to the preview behind it.
			if (
				event.key === 'Escape' &&
				!(event.target instanceof Element && event.target.closest('[role=dialog], dialog[open]'))
			)
				togglePreview();
			return;
		}
		if ((key === 'f10' && event.shiftKey) || key === 'contextmenu') return cardMenu(event);
		if (mod && key === 'd') clipboard.duplicate(event);
		else if (mod && key === 's') {
			// Saving a draft and making a site public are different actions.
			if (event.defaultPrevented) return;
			event.preventDefault();
			if (document.querySelector('[role=dialog]:not([hidden]), dialog[open]')) return;
			ed.say(
				guest
					? 'Open Publish to check your local draft.'
					: 'Use Publish to make your changes public.'
			);
		} else if (mod && (key === 'z' || key === 'y') && !typing(event.target)) {
			event.preventDefault();
			if (key === 'y' || event.shiftKey) ed.redo();
			else ed.undo();
		} else if (event.key === 'Escape') {
			if (event.defaultPrevented && !(event.target as HTMLElement).isContentEditable) return;
			if ((event.target as HTMLElement).closest('[role=dialog]')) return;
			(document.activeElement as HTMLElement | null)?.blur();
			ed.select(null);
		}
	}
	const clipboard = canvasClipboard(
		ed,
		() =>
			!restored ||
			ed.contentOnly ||
			!!adding ||
			!!creating ||
			!!newLink ||
			!!original ||
			choosing ||
			siteOpen ||
			publishOpen ||
			accountOpen ||
			helpOpen ||
			addressOpen
	);
	let docked = $derived(sidebar && !small.current);
	const titles: Record<AddKind, string> = {
		elements: 'Add',
		sections: 'Add a section',
		sticker: 'Add sticker',
		page: 'Add a page'
	};
	let label = $derived(
		ed.snap.saving || ed.publish === 'saving'
			? 'Publishing'
			: !v3.write
				? 'Saving is off'
				: ed.dirty
					? 'Publish'
					: 'Published'
	);
	async function copyAddress(url: string) {
		try {
			await navigator.clipboard.writeText(url);
			ed.say('Link copied');
		} catch {
			ed.say(url);
		}
	}
	let wasStored = initial.site.cid !== null;
	$effect(() => {
		const last = ed.snap.lastSave;
		if (!last || last.error || wasStored || !last.written.length) return;
		wasStored = true;
		untrack(() => launchConfetti());
	});
	let pictureInput = $state<HTMLInputElement>();
	let preparing = $state(false);
	// Inline labels commit on blur. Their visible text isn't in the local draft yet.
	let buffered = $state(false);
	let pictureTarget: SiteImage = 'icon';
	let pictureError = $state('');
	function onphoto() {
		chooseImage('icon');
	}
	function chooseImage(target: SiteImage) {
		if (!pictureInput || preparing) return;
		pictureTarget = target;
		pictureError = '';
		pictureInput.value = '';
		pictureInput.click();
	}
	async function changePhoto(file?: File) {
		if (!file || preparing) return;
		const target = pictureTarget;
		function error(message: string) {
			if (siteOpen) pictureError = message;
			else ed.say(message);
		}
		if (file.size > 10_000_000) {
			error('Choose a picture up to 10 MB.');
			return;
		}
		preparing = true;
		try {
			const max = { icon: 640, favicon: 256, openGraphImage: 1600 }[target];
			// Keep transparency in tab icons even on Safari's JPEG fallback path.
			const { blob } = await compressImage(
				file,
				900 * 1024,
				max,
				target === 'favicon' ? 'image/png' : undefined
			);
			const image = await icons.add(blob);
			if (target === 'icon') ed.setSitePicture(image);
			else ed.setSharingImage(target, image);
		} catch {
			error('Could not read that picture. Try another image.');
		} finally {
			preparing = false;
		}
	}
	function sharingPreview(key: 'favicon' | 'openGraphImage') {
		const site = ed.doc.site.value;
		const image = siteImage(site, key);
		if (restored && image)
			return icons.preview(site, key) ?? host.images.blobUrl(ed.did, image, { size: 'full' });
	}
	const favicon = $derived(sharingPreview('favicon'));
	const openGraphImage = $derived(sharingPreview('openGraphImage'));
	let avatar = $derived.by(() => {
		const value = ed.doc.site.value;
		const local = restored && icons.preview(value);
		if (local) return local;
		const icon = value.icon?.image;
		if (isImageBlob(icon)) return host.images.blobUrl(ed.did, icon, { size: 'full' });
		return (
			(!iconCid(initial.site.value) && getImage(site.publication, site.did, 'icon')) ||
			site.profile?.avatar
		);
	});
</script>

<svelte:window
	onkeydown={keydown}
	oncontextmenu={cardMenu}
	oncopy={clipboard.copy}
	onpaste={clipboard.paste}
	oncompositionstart={() => clipboard.setComposing(true)}
	oncompositionend={() => clipboard.setComposing(false)}
	onbeforeunload={(event) => {
		if (!leaving && (preparing || buffered || (ed.dirty && v3.write))) event.preventDefault();
	}}
/>

<Head
	favicon={favicon ?? avatar ?? null}
	title={guest ? 'Draft · atmo.page' : getName(site)}
	image=""
	palette={false}
/>

{#snippet account()}
	{#if owner}
		<Account
			{ed}
			handle={data.handle}
			avatar={data.profile?.avatar || avatar}
			href={publicAddress}
			write={v3.write}
			preparing={preparing || buffered}
			{draftConflict}
			bind:active={accountOpen}
			bind:leaving
		/>
	{/if}
{/snippet}

{#snippet structure()}
	<Sidebar
		{ed}
		{split}
		bind:view={tab}
		onguide={() => {
			if (small.current) sidebar = false;
			helpOpen = true;
		}}
		onadd={() => add('sections')}
		onaddpage={() => add('page')}
		onopen={() => small.current && (sidebar = false)}
	/>
{/snippet}

<div
	class="[--atmo-nav-top:3.5rem] [--atmo-sidebar-width:296px]"
	data-page-editor="v3"
	inert={!!original}
	data-designing={original ? '' : undefined}
	data-ready={restored || undefined}
>
	{#if !ed.blank && restored}
		<input
			hidden
			type="file"
			bind:this={pictureInput}
			accept="image/png,image/jpeg,image/webp,image/gif"
			aria-label="Choose site picture"
			onchange={(event) => void changePhoto(event.currentTarget.files?.[0])}
		/>
		<input
			hidden
			type="file"
			accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
			bind:this={filePicker}
			aria-label="Choose an image"
			onchange={(event) => upload(event.currentTarget.files?.[0])}
			oncancel={cancelPick}
		/>
		<input
			hidden
			type="file"
			accept={accepts}
			aria-label="Choose a sticker image"
			bind:this={stickerFile}
			onchange={() => {
				const file = stickerFile?.files?.[0];
				if (file) placeSticker(file);
			}}
		/>
		{#if newLink?.type.cardType === 'grain-gallery'}
			{@const Dialog = small.current ? Sheet : Modal}
			<Dialog
				title="Link a Grain gallery"
				bind:open={
					() => true,
					(open) => {
						if (!open) cancelPick();
					}
				}
			>
				<GrainPicker
					{ed}
					cancel={cancelPick}
					choose={(settings) => {
						if (newLink) finish(newLink, settings);
						newLink = undefined;
					}}
				/>
			</Dialog>
		{:else if newLink}<NewLink
				social={newLink.type.cardType === 'bigsocial'}
				onswitch={newLink.type.cardType === 'bigsocial'
					? () => {
							const target = newLink?.type.type === 'bigsocial' ? 'social-icons' : 'bigsocial';
							const entry = ed.fitting.find((e) => e.type.type === target);
							if (entry) newLink = entry;
						}
					: undefined}
				bigIcon={newLink.type.type === 'bigsocial'}
				tile={newLink.type.cardType === 'webtile'}
				feed={newLink.type.cardType === 'rssFeed'}
				button={newLink.type.cardType === 'button'}
				oncancel={cancelPick}
				onadd={(settings) => {
					if (newLink) finish(newLink, settings);
					newLink = undefined;
					added = false;
				}}
			/>{/if}
		{#if addresses}<SiteAddress
				{ed}
				handle={data.handle}
				bind:open={addressOpen}
				offer={offerAddress}
				onregistration={(url, free) => {
					if (!free || !canonicalHost(publicAddress)) registered = url;
				}}
			/>{/if}
		<header
			class:hidden={!!original}
			class="editor-header border-base-300/70 dark:border-base-700 dark:bg-base-900/95 sticky top-0 z-40 flex h-14 items-center gap-0.5 border-b bg-white/95 px-1.5 backdrop-blur-md max-[370px]:gap-0 sm:gap-1.5 sm:px-4"
		>
			{#if !ed.preview}
				{#if ed.contentFirst}
					<ToggleGroup
						aria-label="Editor mode"
						class="max-sm:[&>button]:px-1.5 max-sm:[&>button]:text-xs"
						bind:value={
							() => (ed.contentOnly ? 'simple' : 'advanced'),
							(value) => {
								if (value) changeMode(value === 'simple');
							}
						}
					>
						<ToggleGroupItem value="simple">Simple</ToggleGroupItem>
						<ToggleGroupItem value="advanced">Advanced</ToggleGroupItem>
					</ToggleGroup>
				{/if}
				{#if !ed.contentOnly}
					<IconButton
						label="Structure"
						aria-expanded={sidebar}
						class="aria-expanded:bg-base-200 dark:aria-expanded:bg-base-700"
						onclick={() => {
							if (sidebar) sidebar = false;
							else panel(tab);
						}}
					>
						<Icon img={PanelLeft} size={19} />
					</IconButton>
				{/if}
				{@render account()}
				<span class="bg-base-300 dark:bg-base-700 mx-1.5 h-5 w-px max-sm:hidden"></span>
				<IconButton label="Undo" disabled={!ed.snap.canUndo} onclick={() => ed.undo()}>
					<Icon img={Undo2} size={18} />
				</IconButton>
				<IconButton label="Redo" disabled={!ed.snap.canRedo} onclick={() => ed.redo()}>
					<Icon img={Redo2} size={18} />
				</IconButton>
			{:else}<span class="px-2 text-sm font-medium">Preview</span>{/if}
			<span class="flex-1"></span>
			{#if !small.current || ed.preview}
				<ToggleGroup
					aria-label="Arrangement"
					class="flex-nowrap md:absolute md:left-1/2 md:-translate-x-1/2 max-[380px]:[&>button]:px-1.5"
					bind:value={
						() => device,
						(value) => {
							if (value !== 'desktop' && value !== 'phone') return;
							if (small.current) phonePreview = value;
							else choice = value;
						}
					}
				>
					<ToggleGroupItem value="desktop" aria-label="Desktop">
						<Icon img={Monitor} size={16} />
					</ToggleGroupItem>
					<ToggleGroupItem value="phone" aria-label="Phone">
						<Icon img={Smartphone} size={16} />
					</ToggleGroupItem>
				</ToggleGroup>
				<span class="flex-1"></span>
			{/if}
			{#if ed.preview}<Button variant="secondary" size="sm" onclick={togglePreview}>
					<Icon img={PenLine} size={16} />Edit
				</Button>
			{:else}
				<Button
					size="sm"
					variant="secondary"
					class="max-sm:px-2"
					bind:ref={designButton}
					onclick={showDesign}
				>
					Design
				</Button>
				<IconButton
					label="Site settings"
					aria-haspopup="dialog"
					aria-expanded={siteOpen}
					class="aria-expanded:bg-base-200 dark:aria-expanded:bg-base-700"
					onclick={() => (siteOpen ? (siteOpen = false) : showSite())}
				>
					<Icon img={Gear} size={19} />
				</IconButton>
				<IconButton label="Preview" onclick={togglePreview}>
					<Icon img={Eye} size={19} />
				</IconButton>
			{/if}
			{#if guest}<div class={ed.preview ? 'hidden' : 'flex items-center gap-2'}>
					<GuestDraft {ed} {guest} {icons} {preparing} {buffered} bind:open={publishOpen} />
				</div>{:else if !ed.preview}
				<Button
					bind:ref={publishButton}
					size="sm"
					class="max-[370px]:px-2 sm:min-w-22 max-[370px]:[&_svg]:hidden"
					loading={ed.publish === 'saving'}
					disabled={preparing || !v3.write || (!ed.dirty && ed.publish !== 'saving')}
					onclick={() => ed.save()}
				>
					{label}
				</Button>
			{/if}
		</header>
		<Modal
			title="Site settings"
			bind:open={siteOpen}
			class="max-w-[38rem] p-4 sm:p-6 [&>header]:mb-4"
		>
			<SiteSettings
				{ed}
				{avatar}
				{favicon}
				{openGraphImage}
				{preparing}
				{pictureError}
				{chooseImage}
				{onphoto}
				name={String(ed.doc.site.value.name || getName(site))}
				onaddress={addresses
					? () => {
							siteOpen = false;
							addressOpen = true;
						}
					: undefined}
			/>
		</Modal>

		{#if draftConflict}
			<p role="alert" class="border-b px-4 py-2 text-center text-sm">
				Another tab changed this draft. Some edits are only in this tab. Copy them before reloading.
			</p>
		{/if}
		{#if ed.partialPublish}
			<p role="alert" class="border-b px-4 py-2 text-center text-sm">
				Publishing stopped. Some changes are already public. Check your site before retrying.
			</p>
		{/if}
		{#if ed.stale.length}
			<div
				role="status"
				class="border-base-300 dark:border-base-800 flex flex-wrap items-center justify-center gap-x-3 border-b px-4 py-1.5 text-[.8125rem]"
			>
				This is the newer version. Your edits are kept.
				<span class="flex">
					<Button variant="link" size="sm" class="px-2" onclick={() => ed.reapply()}>
						Reapply
					</Button>
					<Button variant="link" size="sm" class="px-2" onclick={() => ed.discardStale()}>
						Discard
					</Button>
				</span>
			</div>
		{/if}

		{#if sidebar || small.current}
			<WorkspaceSidebar
				label="Structure"
				bind:open={() => sidebar, (value) => small.current && (sidebar = value)}
				class="dark:bg-base-900 dark:border-base-700 rounded-2xl bg-white shadow-sm transition-[translate,opacity] duration-200 motion-reduce:transition-none max-md:top-3 dark:shadow-sm starting:-translate-x-3 starting:opacity-0 [&>nav]:flex [&>nav]:flex-col"
			>
				{@render structure()}
			</WorkspaceSidebar>
		{/if}

		<ContextProvider data={previewSite} isEditing={!ed.preview}>
			<ImageViewerProvider />
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
			<main
				bind:clientWidth={viewport}
				data-content-only={ed.contentOnly && !ed.preview ? '' : undefined}
				oninputcapture={(event) => {
					if (
						event.target instanceof HTMLElement &&
						event.target.hasAttribute('data-commit-on-blur')
					)
						buffered = true;
				}}
				onfocusoutcapture={() => (buffered = false)}
				inert={ed.publish === 'saving'}
				class={[
					'min-h-[calc(100dvh-3.5rem)] overflow-x-clip',
					'transition-[padding] duration-200 motion-reduce:transition-none',
					docked && 'pl-[calc(var(--atmo-sidebar-width)+12px)]',
					device === 'phone' && !small.current && 'bg-base-200 dark:bg-base-950 py-6'
				]}
				style:height={scaled ? `${Math.max(pageHeight * ed.zoom, 500)}px` : undefined}
				onclick={() => ed.select(null)}
			>
				<div
					bind:clientHeight={pageHeight}
					bind:this={pageRoot}
					data-atmo-site="editor"
					{...theme.attributes}
					style:color-scheme={theme.scheme}
					style:background-color={!ed.preview
						? 'color-mix(in srgb, var(--theme-page-bg) 96%, black)'
						: undefined}
					data-editing={!ed.preview || undefined}
					style:width={scaled ? `${DESKTOP}px` : undefined}
					style:transform={scaled ? `scale(${ed.zoom})` : undefined}
					style:padding-bottom={original ? '22rem' : undefined}
					class={[
						'group/wrapper @container/wrapper relative mx-auto pb-36',
						stickers.length && 'isolate',
						device === 'desktop' && !small.current && 'extend-canvas',
						theme.scheme,
						device === 'phone' && !small.current
							? 'min-h-[40rem] max-w-[390px] overflow-hidden rounded-2xl'
							: 'min-h-[calc(100dvh-3.5rem)] w-full',
						scaled && 'origin-top-left'
					]}
				>
					{#if !ed.preview && !ed.contentOnly}<HeaderTools {ed} />{/if}
					{#snippet identity()}
						<Profile
							{ed}
							{avatar}
							{onphoto}
							header={headerLook?.separate ? slots.profileLayout : headerLook?.layout}
							separate={headerLook?.separate}
							fallbackName={site.profile?.displayName || site.handle}
							fallbackDescription={site.profile?.description ?? ''}
						/>
					{/snippet}
					{#snippet masthead()}
						{#if headerLook}
							<Header
								layout={headerLook.layout}
								items={ed.menu}
								profile={headerLook.separate ? undefined : identity}
								overlay={ed.preview &&
									!side &&
									!slots.topProfile &&
									!!firstVisible &&
									kindOf(firstVisible) === 'hero'}
							>
								{#snippet links()}<HeaderLinks {ed} />{/snippet}
							</Header>
						{/if}
					{/snippet}
					{#if headerLook && !slots.rail}
						{@render masthead()}
					{:else if !headerLook && ed.menu.length}
						<HeaderLinks
							{ed}
							class={`mx-auto flex flex-wrap items-center gap-x-5 gap-y-1 px-8 pt-6 text-sm font-medium @5xl/wrapper:px-12 ${column} ${narrow ? '@5xl/wrapper:max-w-xl' : '@5xl/wrapper:max-w-4xl'}`}
						/>
					{/if}
					<div
						data-preview={ed.preview || undefined}
						data-header-fade={(ed.preview && headerLook?.fade) || undefined}
						class={[
							'mx-auto',
							column,
							side
								? '@5xl/wrapper:grid @5xl/wrapper:max-w-7xl @5xl/wrapper:grid-cols-4'
								: narrow
									? '@5xl/wrapper:max-w-xl'
									: '@5xl/wrapper:max-w-4xl'
						]}
					>
						{#if headerLook && side}
							<div
								class="min-w-0 @5xl/wrapper:sticky @5xl/wrapper:top-16 @5xl/wrapper:max-h-[calc(100dvh-4rem)] @5xl/wrapper:self-start @5xl/wrapper:overflow-y-auto"
							>
								{#if slots.rail}{@render masthead()}{/if}
								{#if slots.sideProfile}<Header
										layout={slots.profileLayout}
										profileOnly
										profile={identity}
									/>{/if}
							</div>
						{:else if side}
							<div class="@5xl/wrapper:sticky @5xl/wrapper:top-16 @5xl/wrapper:self-start">
								<Profile
									{ed}
									{avatar}
									fallbackName={site.profile?.displayName || site.handle}
									fallbackDescription={site.profile?.description ?? ''}
									{onphoto}
									side
								/>
							</div>
						{:else}
							<div></div>
						{/if}
						<div class="@5xl/wrapper:col-start-2 @5xl/wrapper:-col-end-1">
							{#if headerLook && slots.topProfile}
								<div data-profile-column class={narrowIntro ? 'mx-auto max-w-xl' : undefined}>
									<Header layout={slots.profileLayout} profileOnly profile={identity} />
								</div>
							{:else if ed.profile && !side && !headerLook}
								<div data-profile-column class={narrowIntro ? 'mx-auto max-w-xl' : undefined}>
									<Profile
										{onphoto}
										{ed}
										{avatar}
										fallbackName={site.profile?.displayName || site.handle}
										fallbackDescription={site.profile?.description ?? ''}
									/>
								</div>
							{/if}
							{#each ed.content as section (section.id)}
								{@const kind = kindOf(section)}
								{@const layout = sections[kind]}
								{@const Block = blockEditor(kind)}
								{@const current = !ed.preview && ed.several && ed.section === section}
								{@const look = sectionLook(section)}
								{@const photo = photos.get(section.id)}
								{#if ed.preview}
									{#if !look.hidden}
										<SectionFrame look={publicLook(look)} {photo} side={!!side}>
											<Preview
												{section}
												{leaves}
												phone={device === 'phone'}
												stored={views[ed.open]?.atmo.sections.find((n) => n.id === section.id)}
											/>
										</SectionFrame>
									{/if}
								{:else}
									<SectionFrame {look} {photo} editing side={!!side}>
										<!-- svelte-ignore a11y_no_static_element_interactions -->
										<section
											data-section={section.id}
											onpointerdowncapture={(event) =>
												!ed.contentOnly && mediaTransfer(event, ed, section)}
											data-node={layout.cards === 'none' ? section.id : undefined}
											aria-current={current ? 'true' : undefined}
											class={[
												'group/section relative mx-4 mt-6 scroll-mt-20 rounded-xl outline-offset-[10px] lg:mx-8',
												look.hidden && 'outline-base-400 outline-1 outline-dashed',
												(look.width ?? section.style?.width) === 'narrow' &&
													'mx-auto! w-[calc(100%-4rem)] max-w-[31rem]',
												ed.several && 'mt-11 mb-9 scroll-mt-24 outline-1 outline-transparent',
												current && 'outline-base-400! dark:outline-base-600! outline-dashed',
												ed.selected === section.id && 'outline-accent-600! dark:outline-accent-400!'
											]}
											onclick={(event) => {
												event.stopPropagation();
												if (ed.selected) ed.select(null);
												ed.currentId = section.id;
											}}
										>
											{#if photo}
												{@const image = ed.find(photo.leaf.id)?.node}
												<PhotoPaper {photo}>
													{#if image}<InlineCrop {ed} node={image} placement="feature" />{/if}
												</PhotoPaper>
											{/if}
											{#if ed.several}
												<SectionHandle
													{ed}
													{section}
													{current}
													{touch}
													stacked={kind === 'split' && split.stacked(section.id)}
													hidden={!!look.hidden}
													addContent={contentAction(section)}
													insert={() => add('sections')}
												/>
											{/if}
											{#if isBlock(kind) && Block}
												<Block
													bind:this={grids[section.id]}
													{ed}
													{kind}
													{section}
													options={blockOptions(section)}
													{leaves}
													{touch}
													{onslot}
													{onkey}
												/>
											{:else if layout.cards !== 'none' && !isBlock(kind)}
												{@const Canvas = canvases[`./canvas/${layout.canvas}.svelte`]}
												<Canvas
													bind:this={grids[section.id]}
													{ed}
													{section}
													{leaves}
													{touch}
													{onslot}
													{onkey}
												/>
											{:else if layout.canvas === 'Text'}
												<div
													class="prose-base-color prose prose-base dark:prose-invert prose-a:no-underline prose-a:text-accent-600 mx-auto w-full px-6 py-5"
												>
													{#key `${ed.open}:${section.id}:${ed.historyRevision}`}
														<MarkdownField
															value={String(
																(section.content as Record<string, unknown> | undefined)?.text ?? ''
															)}
															label="Text"
															placeholder="Write something…"
															onchange={(markdown) => ed.setText(section, markdown)}
														/>
													{/key}
												</div>
											{:else}
												{@const shown = views[ed.open]?.atmo.sections.find(
													(node) => node.id === section.id
												)}
												{#if shown && shown.type !== 'profile'}
													<div inert><Section node={shown} isMobile={device === 'phone'} /></div>
												{:else if readFeed(section)}
													<FeedRow
														feed={readFeed(section)!}
														guest={!!guest}
														edit={() => ed.openFeed(readFeed(section)!, section)}
													/>
												{:else}
													<p class="text-base-500 py-8 text-center text-sm">
														Made in another app. It stays as it is.
													</p>
												{/if}
											{/if}
										</section>
									</SectionFrame>
								{/if}
							{/each}
							{#if !ed.content.length && !ed.preview}
								<!-- An empty page is an empty block grid: its slots add the first element (and the grid). -->
								<section class="relative mx-4 mt-6 lg:mx-8">
									<Grid
										{ed}
										section={{ id: 'grid', kind: 'container', children: [] }}
										{leaves}
										{touch}
										{onslot}
										{onkey}
									/>
								</section>
							{/if}
							{#if ed.preview}<MadeWithBlento class="block pt-8 text-center" />{/if}
						</div>
					</div>
					{#if stickers.length}
						{#if ed.preview || ed.contentOnly}<StickerLayer {stickers} phone={device === 'phone'} />
						{:else}{#key `${ed.open}:${device}`}<PageStickers
									{ed}
									{stickers}
									phone={device === 'phone'}
								/>{/key}{/if}
					{/if}
				</div>
			</main>

			{#if creating}
				{@const Modal = creating.modal}
				<Modal
					bind:item={creating.item}
					oncreate={() => {
						const { element, item } = creating!;
						creating = null;
						finish(element, $state.snapshot(item.cardData) as Record<string, unknown>);
					}}
					oncancel={() => {
						creating = null;
						cancelPick();
					}}
				/>
			{/if}
		</ContextProvider>

		{#if ed.feedDraft}
			{@const draft = ed.feedDraft}
			<FeedSettings
				feed={draft.feed}
				creating={!draft.node}
				publications={ed.publications}
				oncancel={() => {
					ed.feedDraft = undefined;
					ed.slot = null;
				}}
				onsave={(feed) => {
					if (draft.node) {
						const error = ed.editFeed(draft.node, feed);
						if (error) return error;
					} else {
						const result = ed.addFeedRow(feed);
						if ('error' in result) return result.error;
					}
					ed.feedDraft = undefined;
					void tick().then(focusAdded);
				}}
			/>
		{/if}

		{#if selected && !isSticker(selected) && !isSectionPhoto(selected)}
			<Sheet
				bind:open={() => ed.settingsOpen && !!anchor, (value) => (ed.settingsOpen = value)}
				onCloseAutoFocus={closeFocus}
				title={ed.nameOf(selected)}
				{anchor}
				toggleAnchor={!!selectedCard}
				side={selectedCard ? 'right' : 'bottom'}
				align="start"
			>
				{#key selected.id}
					{#if contextCard === selected.id}<CardTransfer {ed} id={selected.id} />
					{:else}<Settings {ed} node={selected} {touch} {split} />{/if}
				{/key}
			</Sheet>
		{/if}

		{#if !ed.preview && !ed.contentOnly}
			<div
				class="floating-add pointer-events-none fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 sm:right-6 sm:bottom-6"
			>
				<AddButton
					advanced={ed.several}
					cards={ed.canInsertCard}
					bind:open={choosing}
					bind:ref={plus}
					onchoose={add}
					active={!!adding}
					onclose={() => {
						adding = null;
						ed.slot = null;
					}}
				/>
			</div>
			<Modal title="Quick guide" bind:open={helpOpen}>
				<Guide {ed} guest={!!guest} {styled} {previewed} go={guide} />
			</Modal>
		{/if}

		<Sheet
			bind:open={() => !!adding && !!plus, (value) => !value && ((adding = null), (ed.slot = null))}
			title={ed.splitSlot || ed.cardSlot
				? 'Choose a card'
				: adding === 'elements' && ed.several && ed.section
					? `Add to ${ed.sectionName(ed.section)}`
					: titles[adding ?? 'elements']}
			anchor={plus}
			toggleAnchor
			side="top"
			align="end"
			full={adding === 'elements' || adding === 'sections'}
			onCloseAutoFocus={closeFocus}
			class={adding === 'elements'
				? 'w-[28rem]'
				: adding === 'sections'
					? 'flex max-h-[calc(100dvh-8rem)] w-[34rem] flex-col'
					: 'w-80'}
		>
			{#if adding === 'sticker'}
				<StickerPicker
					onselect={placeSticker}
					onlift={liftSticker}
					onfile={placeSticker}
					onupload={() => {
						if (!stickerFile) return;
						stickerFile.value = '';
						stickerFile.click();
					}}
				/>
				{#if stickers.length}
					<ContextProvider data={site} isEditing>
						<p class="mt-3 mb-1 text-xs font-medium">On this page</p>
						<div class="flex gap-1 overflow-x-auto">
							{#each stickers as s, i (s.leaf.id)}
								<button
									type="button"
									class="hover:bg-base-100 dark:hover:bg-base-700 size-12 shrink-0 cursor-pointer rounded-lg p-1"
									aria-label={`Select page sticker ${i + 1}`}
									onclick={() => {
										ed.select(s.leaf.id);
										added = true;
										adding = null;
										void tick().then(focusAdded);
									}}
								>
									<Artwork leaf={s.leaf} ref={s.ref} editing />
								</button>
							{/each}
						</div>
					</ContextProvider>
				{/if}
			{:else if adding}
				<Chooser
					{ed}
					kind={adding}
					onpick={pick}
					ondone={() => ((added = true), (adding = null))}
				/>
			{/if}
		</Sheet>

		{#if ed.note}
			<div
				role="status"
				class="rounded-panel border-base-300 bg-base-50 dark:border-base-800 dark:bg-base-900 fixed top-16 left-1/2 z-50 flex w-max max-w-[94vw] -translate-x-1/2 items-center gap-3 border py-2 pr-2 pl-4 text-sm shadow-sm"
			>
				{ed.note.text}
				{#if ed.note.text === 'Published' && publicAddress}
					{@const url = publicAddress}
					<Button variant="secondary" size="sm" href={url} target="_blank" rel="noopener">
						View site
					</Button>
					<Button size="sm" onclick={() => copyAddress(url)}>Copy link</Button>
				{/if}
				{#if ed.note.action}
					<Button size="sm" variant="secondary" onclick={() => ed.runNoteAction()}>
						{ed.note.action.label}
					</Button>
				{/if}
			</div>
		{/if}

		<Modal
			bind:open={() => ed.publish === 'conflict', (value) => !value && (ed.publish = 'idle')}
			title="This site changed somewhere else"
			description={ed.partialPublish
				? 'Some changes are already public. Another version prevented the rest from publishing.'
				: 'Another version was found while publishing. Reload to review it before replacing it.'}
		>
			<div class="grid gap-2 sm:grid-cols-2">
				<Button
					variant="secondary"
					data-autofocus
					onclick={() => {
						if (draftConflict) ed.publish = 'idle';
						else void ed.reload();
					}}
				>
					{draftConflict ? 'Keep editing' : 'Reload'}
				</Button>
				<Button class="red" onclick={() => ed.overwrite()}>Overwrite</Button>
				<p class="text-base-600 dark:text-base-400 text-xs">
					{draftConflict
						? 'Copy your edits before reloading. Another tab changed this draft.'
						: 'Loads the published version and checks for local drafts.'}
				</p>
				<p class="text-base-600 dark:text-base-400 text-xs max-sm:-order-1 max-sm:hidden">
					Publishes yours and replaces the other version.
				</p>
			</div>
		</Modal>
	{:else if restored}
		<FirstPage
			account={owner ? account : undefined}
			{trial}
			onimport={useTrial}
			onredo={ed.snap.canRedo ? () => ed.redo() : undefined}
			guest={!!guest}
			name={site.profile?.displayName}
			handle={guest ? undefined : site.handle}
			{avatar}
			description={site.profile?.description}
			onpick={(kind, color, links) => {
				ed.start(kind, color, links);
				offerAddress = true;
			}}
		/>
	{:else}<p role="status" class="p-12 text-center text-sm">Opening your page…</p>{/if}
	{#if guest && restored && !guest.failed}<LayoutGift {ed} />{/if}
</div>
{#if original && audition}
	<DesignPicker
		current={original}
		bind:choice={() => audition!, (value) => (audition = value)}
		finish={finishDesign}
	/>
{/if}

<style>
	[data-designing] {
		overflow-anchor: none;
	}
	.editor-header.hidden {
		display: none;
	}
	@media (max-width: 440px) {
		.editor-header {
			gap: 0;
			padding-inline: 3px;
		}
		.editor-header :global(button[aria-label]) {
			width: clamp(28px, 9vw, 38px);
			padding-inline: 0;
		}
	}
	@media (max-width: 359px) {
		.editor-header :global(button) {
			padding-inline: 5px;
			font-size: 13px;
		}
	}
	/* Native block editors share these layout affordances. Leave their content fields,
	   replacement actions and repeated-item controls mounted. */
	main[data-content-only]
		:global(
			:is(
				.adjust,
				.solo-edit > button,
				[data-remove],
				[data-text-scale],
				[data-media-id] .grip,
				.media-tools .actions button[title='Delete'],
				[aria-label='carousel editor'] .media-tools .add button:first-child
			)
		) {
		display: none;
	}
	main :global(section[data-transfer])::before {
		content: '';
		position: absolute;
		inset: -11px;
		border: 2px solid var(--accent-600);
		border-radius: 1.25rem;
		pointer-events: none;
		z-index: 20;
	}
	main :global(section[data-transfer])::after {
		content: 'Move to ' attr(data-transfer);
		position: absolute;
		z-index: 30;
		top: var(--drop-label);
		left: 50%;
		transform: translate(-50%, -50%);
		pointer-events: none;
		max-width: 80%;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		padding: 0.25rem 0.65rem;
		border-radius: 1rem;
		color: white;
		background: var(--accent-700);
		font: 500 0.8125rem/1.5 system-ui;
	}
	main :global(section[data-transfer] [data-transfer-grid])::after {
		content: '';
		position: absolute;
		pointer-events: none;
		z-index: 20;
		left: var(--drop-x);
		top: var(--drop-y);
		width: var(--drop-w);
		height: var(--drop-h);
		border: 2px dashed var(--accent-600);
		border-radius: 1rem;
		background: color-mix(in srgb, var(--accent-500) 12%, transparent);
	}
	main :global([data-insert])::after {
		content: '';
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 20;
		border: 0 solid var(--accent-600);
	}
	main :global([data-insert='left'])::after {
		border-left-width: 4px;
	}
	main :global([data-insert='right'])::after {
		border-right-width: 4px;
	}
	main :global([data-insert='top'])::after {
		border-top-width: 4px;
	}
	main :global([data-insert='bottom'])::after {
		border-bottom-width: 4px;
	}
	main :global(.card-action) {
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, currentColor 14%, transparent);
		background: var(--color-base-50);
		color: var(--color-base-900);
		box-shadow: 0 1px 5px #0002;
		cursor: pointer;
	}
	/* Automatic dark mode lives on html, not inside main. Explicit page
	   themes can also set their own scheme on the canvas. */
	main :global(.card-action:where(.dark *):not(:where([data-atmo-site].light *))) {
		background: var(--color-base-900);
		border-color: var(--color-base-700);
		color: var(--color-base-200);
		box-shadow: 0 1px 4px #0003;
	}
	main :global(.card-action:hover) {
		color: var(--color-accent-500);
	}
	main :global([data-node] .on-hover) {
		opacity: 0;
		pointer-events: none;
	}
	main :global([data-node]:focus-within .on-hover) {
		opacity: 1;
		pointer-events: auto;
	}
	@media (hover: hover) {
		main :global([data-node]:hover .on-hover) {
			opacity: 1;
			pointer-events: auto;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		main :global(.card-action) {
			transition:
				opacity 120ms,
				color 120ms;
		}
	}
	@media (width < 48rem) {
		main:has(:global(:is(input:not([type='file']), textarea, [contenteditable='true']):focus))
			~ .floating-add {
			visibility: hidden;
		}
	}
	.extend-canvas::before {
		content: '';
		position: absolute;
		inset: 0 100% 0 auto;
		width: calc(var(--atmo-sidebar-width) + 12px);
		background: inherit;
		pointer-events: none;
	}
	[data-editing] :global(.card:not([data-card-surface='transparent'])),
	[data-editing] :global(.row-card) {
		outline: 1px solid color-mix(in srgb, var(--theme-text) 9%, transparent);
		outline-offset: -1px;
	}
</style>
