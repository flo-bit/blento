<script lang="ts">
	/**
	 * The v3 page editor (spec §4.4, round-3 design), staged in Blento on the kit's headless core.
	 * The page is the editor: it is drawn as the published site draws it, with its text edited in
	 * place. One + adds elements, sections and pages; settings open next to what they set; the
	 * sidebar holds the structure. Every change is a core command (undo, drafts, save pipeline).
	 */
	import { onDestroy, onMount, setContext, tick, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page as route } from '$app/state';
	import { user } from '#lib/atproto/index.ts';
	import NewLink from './ui/NewLink.svelte';
	import DesignPicker from './design/Picker.svelte';
	import { applyChoice, readChoice, type Choice } from './design/catalog.ts';
	import { resolveTheme } from '@atmo-dev/kit/page-theme';
	import { readType } from '#lib/page/typography.ts';
	import { controlsFor } from './canvas/controls.ts';
	import { isSocialGroup } from '../page/social.ts';
	import { inheritedLook, newMapStyle } from '../page/look.ts';
	import SiteAddress from './ui/SiteAddress.svelte';
	import FirstPublish from './ui/FirstPublish.svelte';
	import Account from './ui/Account.svelte';
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import { CDN_URL } from '#lib/atproto/settings.ts';
	import { publicActor } from '#lib/components/qr/website.ts';
	import { canonicalHost } from '#lib/subdomains/domains.ts';
	import { subdomainsEnabled } from '#lib/subdomains/host.ts';
	import { MediaQuery, SvelteMap } from 'svelte/reactivity';
	import {
		Button,
		Icon,
		IconButton,
		Modal,
		ToggleGroup,
		ToggleGroupItem,
		WorkspaceSidebar
	} from '@atmo-dev/kit';
	import {
		Eye,
		LayoutTemplate,
		PenLine,
		Paintbrush,
		Monitor,
		PanelLeft,
		Plus,
		Settings as Gear,
		Redo2,
		Smartphone,
		Undo2
	} from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import {
		bindingView,
		gallerySources,
		photoLimit,
		feedView,
		postCarousel,
		readFeed,
		writingLayout
	} from '../page/feed.ts';
	import { liveCanvas, liveSource } from './live-canvas.svelte.ts';
	import FeedRow from './canvas/FeedRow.svelte';
	import FeedSettings from './ui/FeedSettings.svelte';
	import { blankDocument, type PageDocument } from '@atmo-dev/kit/page-editor/core';
	import { templateAccount } from '#lib/home/iterations/personal.svelte.ts';
	import type { takeStarter } from '#lib/home/iterations/intent.ts';
	import { examples, sampleRows } from '#lib/home/iterations/examples.ts';
	import { release, revive } from '#lib/home/iterations/revive.ts';
	import type { Copy } from '#lib/home/iterations/edit-draft.ts';
	import type { WebsiteData } from '#lib/types.ts';
	import type { Leaf as LeafView, ThemeView, ViewNode } from '#lib/page/types.ts';
	import { editorCoverLinks } from './cover-links.ts';
	import { canvasLink, followPreviewLink, linkedPage } from './destination.ts';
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
	import { feedMessage, leafOf, repositoryPreviews } from './bridge.ts';
	import { loadStored } from './reload.ts';
	import { discardChanges } from './discard.ts';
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
	import { elementOf, familyOf, type Element } from './registry.ts';
	import AddButton from './ui/AddButton.svelte';
	import FloatingControl from './ui/FloatingControl.svelte';
	import GuestTemplates from './ui/GuestTemplates.svelte';
	import Chooser from './ui/Chooser.svelte';
	import { pickerDrag, type PickerItem } from './picker-drag.ts';
	import { acceptsContent, integrationTarget, placement, type Placement } from './placement.ts';
	import { isConnected } from './integrations.ts';
	import FirstPage from './ui/FirstPage.svelte';
	import LayoutGift from './ui/LayoutGift.svelte';
	import GuestDraft from './ui/GuestDraft.svelte';
	import NewDrawing from './ui/NewDrawing.svelte';
	import NewFriends from './ui/NewFriends.svelte';
	import Guide from './ui/Guide.svelte';
	import {
		clearStartingPoint,
		startingPoint,
		templateStartAllowed,
		type BlentoReview
	} from './drafts.ts';
	import { guestProjects } from './projects.ts';
	import { count } from '#lib/product.ts';
	import { watchFirstEdit } from './first-edit.ts';
	import { setProjects } from '../page/projects-context.ts';
	import { localProjects } from '../page/projects.ts';
	import {
		hasTrial,
		importTrial,
		readTrial,
		trialRevision,
		type Trial,
		type TrialWriter
	} from './guest.ts';
	import MarkdownField from './ui/MarkdownField.svelte';
	import Settings from './ui/Settings.svelte';
	import Sheet, { editorSheets } from './ui/Sheet.svelte';
	import { MapSnapshots } from './map-snapshot.svelte.ts';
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
	import { layoutMotion } from './canvas/layout-motion.ts';
	import { prefersReducedMotion } from 'svelte/motion';
	import SectionFrame from '#lib/atmo/view/SectionFrame.svelte';
	import Prose from '#lib/components/site/Prose.svelte';
	import { textAlignClasses, textSizeClasses } from '../page/cards/text/styles.ts';
	import PhotoPaper from '#lib/atmo/view/PhotoPaper.svelte';
	import InlineCrop from './canvas/InlineCrop.svelte';
	import { IMAGE_MENU, type ImageMenu } from './canvas/ImageAction.svelte';
	import { isSectionPhoto, photoViews } from '../page/section-photo.ts';
	import { hasSectionContent } from '../page/layout.ts';
	import { sectionLook, publicLook } from '../page/section-look.ts';
	import { sections } from '../page/sections.ts';
	import { blockOptions, isBlock } from '../page/blocks.ts';
	import { cardSlot } from '../page/card.ts';
	import { blockEditor } from '../page-blocks/editor.ts';
	import { setLibrary } from '../page-blocks/stickers/picker.ts';
	import { library, type Pin } from '../page-blocks/stickers/records.ts';
	import StickerPicker from '../page-blocks/stickers/Picker.svelte';
	import Artwork from '../page-blocks/stickers/Artwork.svelte';
	import { accepts, upload as uploadPhotos } from '../page-blocks/media/upload.ts';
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
		ondiscard,
		contentFirst = false,
		dress = (view) => view
	}: {
		/** Optional content-only workspace lock. */
		contentFirst?: boolean;
		ondiscard?: (doc: PageDocument, address: string) => void;
		data: WebsiteData & { canonicalUrl?: string; authDid?: string | null };
		v3: {
			doc: PageDocument;
			views: Record<string, PageView>;
			refreshOnOpen?: boolean;
			pds?: string;
			guest?: {
				failed: boolean;
				siteFiles?: ArrayBuffer[];
				writer: TrialWriter;
				/** Install local navigation for a multi-page demo, before rendering its sections. */
				setupNavigation?: (ed: EditorState) => void;
			};
			write: boolean;
			review?: BlentoReview;
			transfer?: 'ask' | 'skip' | { revision?: string };
			choseBlank?: boolean;
			starterIntent?: ReturnType<typeof takeStarter>;
			offerBlento?: boolean;
			base: string;
		};
		/** Adds to the page's look, from the theme that is shown: stored, or being tried in Design. */
		dress?: (view: ThemeView, site: unknown, page: unknown) => ThemeView;
	} = $props();

	// svelte-ignore state_referenced_locally
	const initial = v3.doc;
	const icons = new SiteIcons();
	let storageConflict = $state(false);
	// svelte-ignore state_referenced_locally
	const host = blentoHost({
		icons,
		onDraftConflict: () => (storageConflict = true),
		blankSite: initial.origin === 'blank',
		viewer: data.authDid ? { did: data.authDid } : null,
		write: v3.write,
		pds: v3.pds,
		// Kit refuses a first save over Blento records without a migration base.
		// An explicit Start fresh or Continue choice freezes the blank base instead.
		...(initial.origin === 'legacy' || (v3.choseBlank && v3.offerBlento)
			? { legacy: async () => initial }
			: {})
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
	let trial = $state(false);
	let opening = $state(false);
	let trialProblem = $state('');
	let publishOpen = $state(false);
	let guestDraft = $state<ReturnType<typeof GuestDraft>>();
	const owner = $derived(
		!guest && data.authDid === initial.did && host.viewer?.did === initial.did
	);
	let intent = $state.raw(untrack(() => v3.starterIntent));
	const accountTemplates = templateAccount(() => {
		if (!owner || initial.did !== v3.doc.did || user.did !== initial.did) return;
		const p = data.profile?.did === initial.did ? data.profile : undefined;
		return {
			did: initial.did,
			handle: data.handle,
			name: p?.displayName,
			description: p?.description,
			avatar: p?.avatar,
			website: p?.website
		};
	});
	let acknowledged = $state(false);
	const loss = $derived(
		owner && !acknowledged && initial.origin === 'legacy' && typeof v3.review === 'object'
			? v3.review
			: undefined
	);
	const addresses = $derived(owner && v3.write && subdomainsEnabled());
	let accountOpen = $state(false);
	let leaving = $state(false);
	let addressOpen = $state(false);
	let firstPublish = $state(false);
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
	setContext(MapSnapshots, ed.mapSnapshots);
	onMount(() => () => {
		ed.mapSnapshots.dispose();
		for (const url of ed.eventCovers) URL.revokeObjectURL(url);
		ed.eventCovers.length = 0;
	});
	ed.checkDraftGeneration = host.drafts?.currentGeneration;
	const draftConflict = $derived(storageConflict || ed.draftDiscarded);
	editorCoverLinks(ed);
	// Let Settings close during compression, but never carry a replacement
	// into Preview, another page, or past the lifetime of this editor.
	$effect(() => {
		if (ed.open && !ed.preview) return ed.imageChanges.clear;
	});
	if (guest && localProjects && untrack(() => !v3.write)) {
		ed.projects = guestProjects(ed);
		setProjects({ projects: () => ed.projects?.views });
	}
	guest?.setupNavigation?.(ed);
	ed.canUploadVideo = () =>
		!!(owner && v3.write && ed.did === initial.did && v3.doc.did === initial.did);
	ed.ownerPds = () =>
		owner && ed.did === initial.did && v3.doc.did === initial.did ? v3.pds : undefined;
	if (!guest && host.viewer?.did === initial.did)
		ed.grainGalleries = () => myGalleries(initial.did);
	if (!guest && host.viewer?.did === initial.did)
		ed.publications = async () => {
			const records = await host.repo.listRecords(initial.did, 'site.standard.publication', {
				limit: 100
			});
			return records.flatMap(({ uri, value }) => {
				if (!uri.startsWith(`at://${initial.did}/site.standard.publication/`)) return [];
				const { name, url } = (value ?? {}) as { name?: unknown; url?: unknown };
				return [
					{
						uri,
						name: typeof name === 'string' && name.trim() ? name : 'Untitled publication',
						...(typeof url === 'string' ? { url } : {})
					}
				];
			});
		};

	// Draft canonical URLs can be unconnected, or resurrected by Undo after a release.
	// Use the server's verified address until a registration actually changes.
	const actor = $derived(data.handle && publicActor(data.handle) ? data.handle : initial.did);
	const origin = PUBLIC_DOMAIN || 'https://atmo.page';
	const fallbackAddress = $derived(`${origin}/p/${actor}`);
	const website = $derived.by(() => {
		const details = ed.publishedDetails;
		return {
			did: initial.did,
			title: details?.title || data.profile?.displayName || actor,
			story: details?.story,
			image: details?.imageCid
				? `${CDN_URL}/img/feed_fullsize/plain/${initial.did}/${details.imageCid}@jpeg`
				: undefined
		};
	});
	// canonicalSiteUrl also returns the old /<actor> redirect when no domain is bound.
	const connected = $derived.by(() => {
		if (!data.canonicalUrl || !URL.canParse(data.canonicalUrl)) return;
		const url = new URL(data.canonicalUrl);
		if (
			url.protocol === 'https:' &&
			url.href === `${url.origin}/` &&
			url.origin !== new URL(origin).origin
		)
			return data.canonicalUrl;
	});
	let registered = $state<string | null>();
	const publicAddress = $derived(
		(registered === undefined ? connected : registered) || fallbackAddress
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
	const live = liveCanvas(
		guest ? undefined : initial.did,
		() => ed.open,
		() => ed.sections,
		initial.pages.filter((p) => untrack(() => !!views[p.rkey]))
	);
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
				const leaf = leafOf(
					node,
					doc,
					published.get(node.id),
					v3.pds,
					!!guest,
					ed.page.value.theme,
					lookTheme
				);
				if (leaf && node.generatedChildren) {
					const body = live.get(node.id) ?? leaf.body;
					const feed = readFeed(node);
					leaf.body =
						feed && body.kind === 'list'
							? {
									...body,
									view: feedView(feed.presentation, bindingView(node)),
									writing: writingLayout(feed),
									photoLimit: photoLimit(feed),
									galleryPhotos: gallerySources(feed.sources) || undefined,
									postCarousel: postCarousel(feed, guest ? undefined : ed.did)
								}
							: body;
				}
				// Editors read the stored record; Preview follows it to the page.
				if (leaf && ed.preview)
					canvasLink(ed.did, leaf.item.cardData, (uri) => linkedPage(ed, uri)?.title);
				out.set(node.id, leaf);
			}
		};
		walk(ed.sections);
		return out;
	});
	ed.listEntries = (id) => {
		const body = leaves.get(id)?.body;
		return body?.kind === 'list' ? body.entries : undefined;
	};
	$effect(() => {
		ed.ownerHandle =
			!guest && data.handle && data.handle !== 'handle.invalid' ? data.handle : undefined;
	});
	let stickers = $derived(stickerViews(ed.sections, (node) => leaves.get(node.id) ?? null));
	const photos = $derived(photoViews(ed.sections, (node) => leaves.get(node.id) ?? null));
	let pageRoot = $state<HTMLDivElement>();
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
			liveSource(node),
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
			if (initial.origin !== 'legacy' && !v3.refreshOnOpen) return;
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
			if (requested === shape) {
				views = { ...views, [rkey]: result as PageView };
				live.refreshed();
			}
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
	// What Customize starts from for the site's own theme.
	const designStored = $derived.by(() => {
		const resolved = resolveTheme(storedTheme);
		return {
			...readType(storedTheme),
			headingFont: resolved.headingFont.id ?? 'geist',
			bodyFont: resolved.bodyFont.id ?? 'geist',
			cardRadius: resolved.cardRadius,
			buttonRadius: resolved.buttonRadius,
			surface: resolved.surface
		};
	});
	const closeSheets = editorSheets();
	let templatesButton = $state<HTMLButtonElement | null>(null);
	let preparing = $state(false);
	const ownerBrowse = $derived(
		!!accountTemplates.current &&
			!preparing &&
			ed.doc.origin === 'blank' &&
			ed.unpublished &&
			ed.doc.pages.length === 1 &&
			!ed.partialPublish &&
			!ed.pages[0].cid &&
			!ed.doc.deleted.length &&
			!ed.stale.length &&
			!draftConflict &&
			!ed.discarding &&
			!ed.snap.saving &&
			ed.publish !== 'saving'
	);
	const canBrowse = $derived(
		ownerBrowse ||
			(guest && !ed.projects && !guest.setupNavigation && !user.pending && !user.isLoggedIn)
	);
	// A reload can leave an earlier picker's history entry underneath this one.
	// Never reopen one belonging to a previous editor.
	const pickerKey = crypto.randomUUID();
	const browsing = $derived(
		canBrowse && !ed.blank && !ed.preview && route.state.guestTemplates === pickerKey
	);
	// Keep the editor (including undo, pending saves and local uploads) mounted behind
	// a shallow history entry. Back returns to the same draft, not a fresh read of storage.
	function browse() {
		(document.activeElement as HTMLElement | null)?.blur();
		closeSheets();
		ed.select(null);
		void goto('', { shallow: true, state: { guestTemplates: pickerKey } });
	}
	$effect.pre(() => {
		if (!browsing) return;
		const top = window.scrollY;
		window.scrollTo({ top: 0, behavior: 'instant' });
		return () => {
			void tick().then(() => {
				templatesButton?.focus({ preventScroll: true });
				window.scrollTo({ top, behavior: 'instant' });
			});
		};
	});
	let priorSidebar = false;
	function showDesign() {
		closeSheets();
		ed.mapSnapshots.flush();
		ed.select(null);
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

	// A soft keyboard can cover the bottom of the canvas without resizing the layout.
	// Follow focus and keyboard changes, not scrolling or browser pinch zoom.
	$effect(() => {
		const root = pageRoot;
		const view = window.visualViewport;
		if (!root || !view || !touch || ed.preview) return;
		let frame = 0;
		const reveal = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				const field = document.activeElement;
				if (view.scale !== 1 || innerHeight - view.height <= 80) {
					root.style.marginBottom = '';
					return;
				}
				if (
					!root.contains(field) ||
					!field?.matches('textarea, input:not([type=range]), [contenteditable=true]')
				)
					return;
				const bottom = view.offsetTop + view.height;
				root.style.marginBottom = `${Math.max(0, innerHeight - bottom)}px`;
				const box = field.getBoundingClientRect();
				// Leave the caret in long documents to the browser.
				if (box.height < view.height - 80 && box.bottom > bottom - 12) {
					window.scrollBy({ top: box.bottom - bottom + 12, behavior: 'instant' });
				}
			});
		};
		view.addEventListener('resize', reveal);
		root.addEventListener('focusin', reveal);
		return () => {
			cancelAnimationFrame(frame);
			view.removeEventListener('resize', reveal);
			root.removeEventListener('focusin', reveal);
			root.style.marginBottom = '';
		};
	});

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
		if (owner && v3.review === true)
			ed.say(
				'Review your Blento copy before publishing. Some cards may look different or need media.'
			);
		// A post-discard remount already retired the reviewed base in the same
		// transaction. Never adopt a choice made after that transaction.
		const published =
			owner && initial.origin === 'stored' && initial.site.cid && !v3.refreshOnOpen
				? host.drafts?.openPublished(initial.did).catch(() => {})
				: undefined;
		void Promise.resolve(published)
			.then(() => ed.restoreDrafts())
			.then(async ({ stale }) => {
				ed.stale = stale;
				if (!pristine() || v3.transfer === 'skip') return;
				if (typeof v3.transfer === 'object') await useTrial(v3.transfer.revision);
				else trial = await hasTrial().catch(() => false);
			})
			.finally(() => (restored = true));
	});

	// --- Adding --------------------------------------------------------------------------------

	let sidebar = $state(false);
	let tab = $state('pages');
	let siteOpen = $state(false);
	let siteButton = $state<HTMLButtonElement | null>(null);
	let newLink = $state.raw<Element>();
	/** The address a new link dialog starts with (a platform picked by name). */
	let linkPrefill = $state<string>();
	let filePicker = $state<HTMLInputElement>();
	function cancelPick() {
		newLink = undefined;
		ed.endAdd();
	}
	function chooseImages(multiple: boolean) {
		if (!filePicker) return;
		adding = null;
		filePicker.multiple = multiple;
		filePicker.value = '';
		filePicker.click();
	}
	function upload(files: FileList | null) {
		if (files && files.length > 1 && filePicker?.multiple) {
			uploadPhotos(ed, ed.insertion?.collection, Array.from(files));
			ed.endAdd();
			void tick().then(focusAdded);
			return;
		}
		const file = files?.[0];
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
		ed.endAdd();
		void tick().then(focusAdded);
	}
	let adding = $state<AddKind | null>(null);
	let plus = $state<HTMLButtonElement | null>(null);
	let added = false;
	let insertionTrigger: HTMLElement | null = null;
	function rememberInsertionTrigger() {
		insertionTrigger =
			document.activeElement?.closest<HTMLElement>(
				'[data-seam], [data-free], [data-insertion-trigger]'
			) ?? null;
	}
	let target = $state.raw<{ id: string; element: HTMLElement } | null>(null);
	let anchor = $derived(target && target.id === ed.selected ? target.element : null);
	let grids = $state<
		Record<string, { editText?(id: string): void; stacked?(): boolean; isDragging?(): boolean }>
	>({});
	const draggingCard = $derived(Object.values(grids).some((grid) => grid?.isDragging?.()));
	$effect(() => {
		const root = pageRoot;
		if (!root || ed.preview || draggingCard || prefersReducedMotion.current) return;
		return untrack(() => layoutMotion(ed, root));
	});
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
	function cardSide(anchor?: HTMLElement | null) {
		return anchor?.matches('[data-settings-button="center"], [data-node]') ? 'center' : 'right';
	}
	const imageMenu = setContext<ImageMenu>(IMAGE_MENU, new SvelteMap());
	const imageTools = $derived(ed.selected ? imageMenu.get(ed.selected) : undefined);
	let selected = $derived(ed.selectedNode);
	let selectedCard = $derived(selected && ed.find(selected.id)?.parent ? selected : undefined);
	const headerLook = $derived(readHeader(ed.page.value.theme));
	const slots = $derived(headerSlots(headerLook, ed.profileOf(ed.page), ed.menu.length));
	let side = $derived(slots.side && (!!headerLook || device === 'desktop'));

	const previewSections = $derived(
		ed.content.filter((node) => {
			if (sectionLook(node).hidden) return false;
			const kind = kindOf(node);
			return hasSectionContent(
				kind,
				node.children?.some((child) => leaves.get(child.id)) ?? false,
				node.label,
				(node.style as { canvas?: unknown } | undefined)?.canvas
			);
		})
	);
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

	let docked = $derived(sidebar && !small.current);
	// Keep the desktop arrangement usable when the sidebar takes the canvas below 1024px.
	let desktopColumn = $derived(device === 'desktop' && !narrow && docked);
	let column = $derived(desktopColumn ? 'max-w-4xl' : 'max-w-lg');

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
	let previewButton = $state<HTMLButtonElement | null>(null);
	let editButton = $state<HTMLButtonElement | null>(null);
	function togglePreview() {
		closeSheets();
		ed.mapSnapshots.flush();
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
				previewSections.every(
					(section) => !section.children?.length && needsItems.has(kindOf(section))
				)
			) {
				ed.say('Empty and hidden sections don’t appear in Preview.');
			}
			ed.select(null);
			sidebar = false;
			adding = null;
			helpOpen = false;
			siteOpen = false;
		}
		const preview = ed.preview;
		const previous = editingPosition;
		void tick().then(() => {
			if (ed.preview !== preview) return;
			const target = preview ? editButton : previewButton;
			target?.focus({ preventScroll: true });
			if (!prefersReducedMotion.current) {
				target?.animate(
					{ opacity: [0.4, 1], scale: [0.96, 1] },
					{ duration: 150, easing: 'ease-out' }
				);
			}
			if (preview) window.scrollTo({ top: 0, behavior: 'instant' });
			else
				requestAnimationFrame(() => {
					if (!ed.preview && previous?.page === ed.open)
						window.scrollTo({ top: previous.y, behavior: 'instant' });
				});
		});
	}
	async function showSite() {
		closeSheets();
		ed.select(null);
		if (small.current) sidebar = false;
		// Release the old focus scope before Kit captures the modal's return target.
		await tick();
		siteButton?.focus({ preventScroll: true });
		siteOpen = true;
	}
	function panel(view: string) {
		ed.select(null);
		tab = view;
		sidebar = true;
		siteOpen = false;
	}
	function guide(step: 'card' | 'style' | 'preview' | 'structure' | 'publish') {
		helpOpen = false;
		setTimeout(() => {
			if (step === 'card') add('elements');
			if (step === 'style') showDesign();
			if (step === 'preview') togglePreview();
			if (step === 'structure') panel('sections');
			if (step === 'publish') {
				if (guest) {
					if (!ed.projects) count('publish_intent');
					publishOpen = true;
				} else publishButton?.focus();
			}
		}, 100);
	}
	let importing = false;
	let templateGeneration = 0;
	$effect(() => {
		if (restored && !ed.projects) return untrack(() => watchFirstEdit(ed, () => importing));
	});
	const ownerDraft = {
		switchProblem: () => (!ownerBrowse ? 'Your draft changed. Go back to your draft.' : undefined),
		async replace(copy: Copy, current: () => boolean) {
			const allowed = () => ownerBrowse && current();
			if (
				!allowed() ||
				(ed.checkDraftGeneration && !(await ed.checkDraftGeneration())) ||
				!allowed()
			)
				throw Error('Draft changed');
			const doc = revive(copy.doc, copy.images);
			let adopted = false;
			try {
				adopted = startCopy({ doc }, true);
				if (!adopted) throw Error('Draft changed');
				history.back();
			} finally {
				if (!adopted) release(doc);
			}
		}
	};
	async function startTemplate(copy: Trial) {
		if (guest) return startCopy(copy);
		if (!accountTemplates.current || !pristine(false)) return false;
		const before = ed.doc;
		if (!(await templateStartAllowed(initial, !!v3.choseBlank))) {
			storageConflict = true;
			return false;
		}
		return !!accountTemplates.current && pristine(false) && ed.doc === before && startCopy(copy);
	}
	function startCopy(copy: Trial, confirmedReplacement = false) {
		importing = true;
		try {
			return applyCopy(copy, confirmedReplacement);
		} finally {
			importing = false;
		}
	}
	function applyCopy({ doc, siteFiles }: Trial, confirmedReplacement: boolean) {
		if (confirmedReplacement ? !ownerBrowse : !ed.blank) return false;
		const target = confirmedReplacement ? blankDocument(initial.did, ed.pages[0].rkey) : ed.doc;
		const draft = importTrial(doc, target);
		icons.restore(siteFiles);
		if (
			!ed.edit((current) => {
				current.site = draft.site;
				current.pages = draft.pages;
				current.tasks = draft.tasks;
			})
		)
			return false;
		templateGeneration++;
		ed.openPage(ed.home?.rkey ?? ed.pages[0].rkey);
		trial = false;
		return true;
	}
	let active = true;
	onDestroy(() => (active = false));
	function pristine(requireWrite = true) {
		return (
			active &&
			owner &&
			(!requireWrite || v3.write) &&
			v3.doc.did === initial.did &&
			ed.doc.origin === 'blank' &&
			ed.unpublished &&
			ed.blank &&
			!ed.snap.dirty &&
			!ed.stale.length &&
			!draftConflict
		);
	}
	async function useTrial(expected?: string) {
		if (opening || !pristine()) return;
		opening = true;
		trialProblem = '';
		try {
			const copy = await readTrial('draft', expected);
			const { base, existing } = await startingPoint(initial.did);
			if (
				!pristine() ||
				existing ||
				!!base !== !!v3.choseBlank ||
				(base &&
					(base.doc.origin !== 'blank' || base.doc.site.value.home !== initial.site.value.home))
			) {
				storageConflict = true;
				trialProblem = 'Your account draft changed. Reload to review it.';
			} else if (!copy || (await trialRevision()) !== (copy.revision ?? 'legacy')) {
				trialProblem = 'The browser draft changed. Open the latest version instead?';
			} else if (pristine() && startCopy(copy)) {
				if (expected) firstPublish = true;
				return;
			} else throw new Error('Could not copy draft');
		} catch {
			trialProblem = 'Could not open this draft. It’s still in this browser.';
		} finally {
			opening = false;
		}
		trial = true;
	}
	function addLocal(section: PageNode) {
		rememberInsertionTrigger();
		ed.select(null);
		ed.slot = null;
		ed.currentId = section.id;
		ed.beginAdd('local', section);
		adding = 'elements';
	}
	function add(to: AddKind, after?: PageNode, before = false) {
		if (ed.contentOnly) return;
		rememberInsertionTrigger();
		if (to === 'elements' || to === 'sections')
			ed.beginAdd(before ? 'before' : after ? 'seam' : 'global', after);
		else ed.endAdd();
		if (to === 'sticker') stickerPage = ed.open;
		ed.select(null);
		if (small.current) sidebar = false;
		adding = to;
	}
	async function insertLayout({
		id,
		preset
	}: {
		id: Parameters<EditorState['addSection']>[1];
		preset: Parameters<EditorState['addSection']>[0];
	}) {
		const key = ed.addSection(preset, id);
		ed.endAdd();
		adding = null;
		if (!key) return;
		await tick();
		const root = document.querySelector<HTMLElement>(`[data-section="${CSS.escape(key)}"]`);
		root?.scrollIntoView({ block: 'nearest' });
		if (id === 'text')
			root?.querySelector<HTMLElement>('[contenteditable=true], textarea')?.focus();
	}
	let appDrop = $state.raw<{
		category?: 'music' | 'photos';
		id?: string;
		family?: string;
		initial?: string;
		target: Placement;
	}>();
	let stopDrag: (() => void) | undefined;
	onDestroy(() => stopDrag?.());
	function lift(event: PointerEvent, _name: string, item: PickerItem) {
		stopDrag?.();
		stopDrag = pickerDrag(
			ed,
			event,
			item,
			() => {
				adding = null;
			},
			(target) => {
				if (!target) {
					ed.endAdd();
					plus?.focus({ preventScroll: true });
					return;
				}
				ed.insertion = target;
				ed.slot = target.collection ? null : cardSlot(ed.open);
				if ('layout' in item) void insertLayout(item.layout);
				else if ('element' in item) {
					if (item.photos) chooseImages(true);
					else pick(item.element, item.settings, item.prefill);
				} else if ('family' in item) {
					// Choose the variant for the destination it was dropped on, if there is a choice.
					const fit = ed.fitting.filter((entry) => familyOf(entry) === item.family);
					if (fit.length === 1) pick(fit[0]);
					else {
						appDrop = { family: item.family, target };
						adding = 'elements';
					}
				} else {
					if ('app' in item)
						appDrop = {
							id: item.app,
							initial: item.initial,
							category: item.photos ? 'photos' : undefined,
							target
						};
					else appDrop = { category: item.category, target };
					adding = 'elements';
				}
			}
		);
	}
	/** An element was picked in the chooser: added now, or after its creation dialog. */
	function pick(element: Element, settings?: Record<string, unknown>, prefill?: string) {
		const kind = element.type.cardType;
		linkPrefill = prefill;
		if (
			!settings &&
			kind === 'text' &&
			(ed.cardSlot?.card === 'new' ||
				(ed.insertion?.implicit && !acceptsContent(ed.insertion, element)))
		) {
			void insertLayout({ id: 'text', preset: 'text' });
			return;
		}
		if (!settings && kind === 'image') return chooseImages(false);
		if (
			!settings &&
			['link', 'button', 'bigsocial', 'rssFeed', 'webtile', 'grain-gallery'].includes(kind)
		) {
			adding = null;
			newLink = element;
			return;
		}
		const definition = CardDefinitionsByType[element.type.cardType];
		const modal =
			kind === 'draw'
				? NewDrawing
				: kind === 'friends'
					? NewFriends
					: element.needs === 'create' && definition?.creationModalComponent;
		if (!settings && modal) {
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
			creating = { element, item, modal };
			return;
		}
		finish(element, settings);
	}
	function finish(element: Element, settings?: Record<string, unknown>) {
		const result = ed.addElement(element, settings);
		ed.endAdd();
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
		node.scrollIntoView({
			block: 'nearest',
			behavior:
				touch || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
		});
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
		const origin = insertionTrigger;
		insertionTrigger = null;
		if (!added && !id) return (origin?.isConnected ? origin : plus)?.focus({ preventScroll: true });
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
		if (!id) return;
		const key = CSS.escape(id);
		// Crop has its own focus target (and may already have opened a modal).
		if (anchor?.matches('.edit-image[hidden]')) return;
		const trigger =
			document.querySelector<HTMLElement>(`[data-section-handle] [data-settings="${key}"]`) ??
			document.querySelector<HTMLElement>(`[data-node="${key}"]`);
		trigger?.focus({ preventScroll: true });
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
		cell: Cell | { index: number } | import('../page/split.ts').SplitSide,
		quick?: 'text' | 'image' | 'link' | 'grain-gallery'
	) {
		if (ed.contentOnly && !quick) return;
		rememberInsertionTrigger();
		ed.select(null);
		ed.currentId = section.id;
		ed.beginAdd(
			'local',
			section,
			typeof cell === 'string'
				? { section: section.id, split: cell, page: ed.open, original: section }
				: { section: section.id, ...cell }
		);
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
		ed.beginAdd('local', section, cardSlot(ed.open, section));
		if (small.current) sidebar = false;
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
		if (
			browsing ||
			!restored ||
			event.isComposing ||
			ed.feedDraft ||
			accountOpen ||
			addressOpen ||
			firstPublish
		)
			return;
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
				!event.defaultPrevented &&
				!publishOpen &&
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
			if (adding || creating || newLink) return;
			(document.activeElement as HTMLElement | null)?.blur();
			ed.select(null);
			ed.currentId = null;
		}
	}
	function clearOffscreen() {
		if (
			!ed.currentId ||
			ed.preview ||
			adding ||
			creating ||
			newLink ||
			ed.insertion ||
			ed.settingsOpen ||
			ed.feedDraft ||
			typing(document.activeElement)
		)
			return;
		const box = document
			.querySelector(`[data-section="${CSS.escape(ed.currentId)}"]`)
			?.getBoundingClientRect();
		if (!box || box.bottom <= 0 || box.top >= innerHeight) {
			ed.select(null);
			ed.currentId = null;
		}
	}
	const clipboard = canvasClipboard(
		ed,
		() =>
			!restored ||
			browsing ||
			ed.contentOnly ||
			!!adding ||
			!!creating ||
			!!newLink ||
			!!original ||
			siteOpen ||
			publishOpen ||
			firstPublish ||
			accountOpen ||
			helpOpen ||
			addressOpen,
		(href) => {
			add('elements');
			if (ed.insertion) appDrop = { initial: href, target: ed.insertion };
		},
		(initial) => {
			if (!integrationTarget(ed, placement(ed, 'global')).feeds) return false;
			add('elements');
			appDrop = { family: 'video', initial, target: ed.insertion! };
			return true;
		}
	);
	const titles: Record<AddKind, string> = {
		elements: 'Add',
		sections: 'Add a section',
		sticker: 'Add sticker',
		page: 'Add a page'
	};
	function requestPublish() {
		count('publish_intent');
		if (ed.unpublished) {
			pictureError = '';
			firstPublish = true;
		} else void ed.save();
	}
	async function copyAddress(url: string) {
		try {
			await navigator.clipboard.writeText(url);
			count('share_copy');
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
		// Only this editor's first successful publish retires its own Blento base.
		if (owner && ed.doc.site.cid) void clearStartingPoint(initial.did, initial).catch(() => {});
	});
	let pictureInput = $state<HTMLInputElement>();
	// Inline labels commit on blur. Their visible text isn't in the local draft yet.
	let buffered = $state(false);
	async function discard(reviewed: PageDocument) {
		if (!ondiscard || !host.drafts) return 'This draft can’t be discarded here.';
		const result = await discardChanges(
			ed,
			reviewed,
			host.drafts,
			() =>
				active &&
				owner &&
				restored &&
				!leaving &&
				!draftConflict &&
				!preparing &&
				!buffered &&
				reviewed.did === initial.did &&
				v3.doc.did === initial.did
		);
		if (typeof result === 'string') return result;
		ondiscard(result, publicAddress);
	}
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
		const generation = templateGeneration;
		function error(message: string) {
			if (siteOpen || firstPublish) pictureError = message;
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
			if (!active || generation !== templateGeneration || (!guest && !accountTemplates.current))
				return;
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
	const homeImage = $derived(siteImage(ed.home?.value, 'openGraphImage'));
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
	const profile = $derived({
		avatar,
		onphoto,
		fallbackName: site.profile?.displayName || site.handle,
		fallbackDescription: site.profile?.description ?? ''
	});
</script>

<svelte:window
	onkeydown={keydown}
	oncontextmenu={cardMenu}
	oncopy={clipboard.copy}
	onscroll={clearOffscreen}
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
			{website}
			handle={data.handle}
			avatar={data.profile?.avatar || avatar}
			href={publicAddress}
			write={v3.write}
			preparing={preparing || buffered}
			{draftConflict}
			discard={ondiscard ? discard : undefined}
			bind:active={accountOpen}
			bind:leaving
		/>
	{/if}
{/snippet}

{#snippet structure()}
	<Sidebar
		{ed}
		{profile}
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
	class="[--atmo-sidebar-width:296px]"
	data-page-editor="v3"
	inert={!!original || browsing}
	class:browsing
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
			onchange={(event) => upload(event.currentTarget.files)}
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
		{:else if newLink}
			{@const social = newLink.type.cardType === 'bigsocial'}
			{@const bigIcon = newLink.type.type === 'bigsocial'}
			{@const alternate =
				social && ed.fitting.find((e) => e.type.type === (bigIcon ? 'social-icons' : 'bigsocial'))}
			<NewLink
				{ed}
				{social}
				{bigIcon}
				onswitch={alternate ? () => (newLink = alternate) : undefined}
				initial={linkPrefill}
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
				choosing={firstPublish}
				onregistration={(url, free) => {
					if (!free || !canonicalHost(publicAddress)) registered = url;
				}}
			/>{/if}
		{#if firstPublish}
			<FirstPublish
				{ed}
				{website}
				href={publicAddress}
				defaultHref={fallbackAddress}
				replacesBlento={!!v3.offerBlento}
				handle={data.handle}
				name={String(ed.doc.site.value.name || profile.fallbackName)}
				bio={String(ed.doc.site.value.description ?? profile.fallbackDescription)}
				pageImage={homeImage && host.images.blobUrl(ed.did, homeImage, { size: 'full' })}
				{avatar}
				{favicon}
				{openGraphImage}
				{preparing}
				{pictureError}
				{chooseImage}
				blocked={!owner || !v3.write || !!loss || buffered || draftConflict || !!ed.stale.length}
				{addressOpen}
				onaddress={addresses ? () => (addressOpen = true) : undefined}
				onclose={() => {
					firstPublish = false;
					pictureError = '';
					void tick().then(() => publishButton?.focus({ preventScroll: true }));
				}}
			/>
		{/if}
		<header
			class:hidden={!!original}
			class="editor-header border-base-300/70 dark:border-base-700 dark:bg-base-900/95 sticky top-0 z-40 flex items-center border-b bg-white/95 backdrop-blur-md sm:gap-1.5"
		>
			{#if !ed.preview}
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
			{:else}<span class="px-2 text-sm font-medium max-sm:sr-only">Preview</span>{/if}
			<span class="flex-1" class:hidden={ed.preview && small.current}></span>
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
					<ToggleGroupItem value="desktop" aria-label="Desktop" title="Desktop">
						<Icon img={Monitor} size={16} />
					</ToggleGroupItem>
					<ToggleGroupItem value="phone" aria-label="Phone" title="Phone">
						<Icon img={Smartphone} size={16} />
					</ToggleGroupItem>
				</ToggleGroup>
				<span class="flex-1"></span>
			{/if}
			{#if ed.preview}<Button
					bind:ref={editButton}
					variant="secondary"
					class="min-w-11 max-sm:mr-1.5 max-[380px]:[&_svg]:hidden"
					size="sm"
					onclick={togglePreview}
				>
					<Icon img={PenLine} size={16} />Edit
				</Button>
			{:else}
				<IconButton
					label="Design"
					aria-haspopup="dialog"
					bind:ref={designButton}
					onclick={showDesign}
				>
					<Icon img={Paintbrush} size={19} />
				</IconButton>
				<IconButton
					label="Site settings"
					bind:ref={siteButton}
					aria-haspopup="dialog"
					aria-expanded={siteOpen}
					class="aria-expanded:bg-base-200 dark:aria-expanded:bg-base-700"
					onclick={() => (siteOpen ? (siteOpen = false) : showSite())}
				>
					<Icon img={Gear} size={19} />
				</IconButton>
				<IconButton bind:ref={previewButton} label="Preview" onclick={togglePreview}>
					<Icon img={Eye} size={19} />
				</IconButton>
			{/if}
			{#if guest}<div class="flex items-center gap-2">
					<GuestDraft
						bind:this={guestDraft}
						oncancelDiscard={() => siteButton?.focus({ preventScroll: true })}
						{ed}
						{guest}
						{icons}
						{preparing}
						{buffered}
						bind:open={publishOpen}
					/>
				</div>{:else}
				{#if ed.unpublished && !ed.partialPublish}<span
						class="text-base-500 dark:text-base-400 mr-2 text-xs max-md:hidden"
					>
						Not published
					</span>{/if}
				<Button
					bind:ref={publishButton}
					size="sm"
					class="max-sm:px-2 max-sm:text-[.6875rem] sm:min-w-22 max-[370px]:[&_svg]:hidden"
					loading={ed.publish === 'saving'}
					aria-describedby={loss ? 'blento-review' : undefined}
					disabled={ed.draftDiscarded ||
						!!loss ||
						preparing ||
						!v3.write ||
						(!ed.dirty && ed.publish !== 'saving')}
					onclick={requestPublish}
				>
					{v3.write ? ed.publishLabel : 'Saving is off'}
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
				{profile}
				{favicon}
				{openGraphImage}
				{preparing}
				{pictureError}
				{chooseImage}
				{owner}
				name={String(ed.doc.site.value.name || getName(site))}
				onaddress={addresses
					? () => {
							siteOpen = false;
							addressOpen = true;
						}
					: undefined}
			/>
			{#if guestDraft}
				<Button
					variant="ghost"
					size="sm"
					class="red mt-4"
					disabled={!guestDraft.canDiscard()}
					title={!guestDraft.canDiscard() ? 'Save this draft before discarding it.' : undefined}
					onclick={() => {
						siteOpen = false;
						guestDraft?.confirmDiscard();
					}}
				>
					Discard local draft…
				</Button>
			{/if}
		</Modal>

		{#if loss}
			<div
				class="border-base-300 dark:border-base-800 dark:bg-base-900 sticky top-(--atmo-nav-top) z-40 flex items-center justify-center gap-3 border-b bg-white px-4 py-2 text-sm"
			>
				<p id="blento-review" role="status">
					{#if loss.omitted}{loss.omitted === 1 ? '1 card' : `${loss.omitted} cards`} couldn’t be copied.{/if}
					{#if loss.partial}Some cards could only be copied in part.{/if}
					Your original Blento is unchanged.
				</p>
				<Button
					size="sm"
					variant="secondary"
					class="shrink-0"
					aria-describedby="blento-review"
					onclick={() => (acknowledged = true)}
				>
					Got it
				</Button>
			</div>
		{/if}
		{#if draftConflict}
			<p role="alert" class="border-b px-4 py-2 text-center text-sm">
				{#if ed.draftDiscarded}
					This draft was discarded in another tab. Copy anything you need, then reload before
					publishing.
				{:else}
					Another tab changed this draft. Some edits are only in this tab. Copy them before
					reloading.
				{/if}
			</p>
		{/if}
		{#if ed.partialPublish && !firstPublish}
			<p role="alert" class="border-b px-4 py-2 text-center text-sm">{ed.partialMessage}</p>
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
				onclick={() => {
					ed.select(null);
					ed.currentId = null;
				}}
			>
				<div
					bind:clientHeight={pageHeight}
					bind:this={pageRoot}
					onclickcapture={(event) => followPreviewLink(ed, event)}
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
					{#snippet identity()}
						<Profile
							{ed}
							{profile}
							header={headerLook?.separate ? slots.profileLayout : headerLook?.layout}
							separate={headerLook?.separate}
						/>
					{/snippet}
					{#snippet navigation()}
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
						{:else if ed.menu.length}
							<HeaderLinks
								{ed}
								class={`mx-auto flex flex-wrap items-center gap-x-5 gap-y-1 px-8 pt-6 text-sm font-medium @5xl/wrapper:px-12 ${column} ${narrow ? '@5xl/wrapper:max-w-xl' : '@5xl/wrapper:max-w-4xl'}`}
							/>
						{/if}
					{/snippet}
					{#snippet masthead()}
						{#if !ed.preview && !ed.contentOnly && ed.menu.length && headerLook?.layout !== 'none'}
							<div data-edit-region class="relative flow-root">
								{@render navigation()}
								<div
									class="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto flex max-w-lg justify-end px-3 @5xl/wrapper:max-w-4xl [&_button]:pointer-events-auto"
								>
									<HeaderTools {ed} />
								</div>
							</div>
						{:else}
							{@render navigation()}
						{/if}
					{/snippet}
					{#if !slots.rail}{@render masthead()}{/if}
					<div
						data-preview={ed.preview || undefined}
						style:--normal-column={desktopColumn ? 'var(--container-4xl)' : undefined}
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
								<Profile {ed} {profile} side />
							</div>
						{:else}
							<div></div>
						{/if}
						<div data-editor-content class="@5xl/wrapper:col-start-2 @5xl/wrapper:-col-end-1">
							{#if headerLook && slots.topProfile}
								<div data-profile-column class={narrowIntro ? 'mx-auto max-w-xl' : undefined}>
									<Header layout={slots.profileLayout} profileOnly profile={identity} />
								</div>
							{:else if ed.profile && !side && !headerLook}
								<div data-profile-column class={narrowIntro ? 'mx-auto max-w-xl' : undefined}>
									<Profile {ed} {profile} />
								</div>
							{/if}
							{#each ed.content as section (section.id)}
								{@const kind = kindOf(section)}
								{@const layout = sections[kind]}
								{@const Block = blockEditor(kind)}
								{@const current =
									!ed.preview &&
									ed.currentId === section.id &&
									(touch ||
										isConnected(section) ||
										ed.content.length > 1 ||
										!!adding ||
										ed.selected === section.id)}
								{@const look = sectionLook(section)}
								{@const photo = photos.get(section.id)}
								{#if ed.preview}
									{#if previewSections.includes(section)}
										<SectionFrame look={publicLook(look)} {photo} side={!!side}>
											<Preview
												{section}
												{leaves}
												phone={device === 'phone'}
												solo={previewSections.length === 1}
												stored={readFeed(section)
													? (leaves.get(section.id) ?? undefined)
													: views[ed.open]?.atmo.sections.find((n) => n.id === section.id)}
											/>
										</SectionFrame>
									{/if}
								{:else}
									{@const remaining = owner && examples(section, ed.doc)}
									<SectionFrame {look} {photo} editing side={!!side}>
										<!-- svelte-ignore a11y_no_static_element_interactions -->
										<section
											data-section={section.id}
											data-grid-canvas={kind === 'grid' || undefined}
											onpointerdowncapture={(event) =>
												!ed.contentOnly && mediaTransfer(event, ed, section)}
											data-node={layout.cards === 'none' ? section.id : undefined}
											aria-current={current ? 'true' : undefined}
											class={[
												// The box Preview draws: its wrapper's padding, no editor margins.
												// Controls float over it, and the outline sits inside.
												// Raised while in use, so its seam control paints over the next section.
												'group/section relative scroll-mt-20 -outline-offset-2 focus-within:z-[1] hover:z-[1]',
												current && 'z-[1]',
												// Leave the first boundary accessible below the sticky editor bar.
												!ed.contentOnly && ed.content[0] === section && 'mt-5',
												kind === 'grid'
													? 'px-2 pt-4 pb-8 lg:px-8 lg:pt-8'
													: (isBlock(kind) || kind === 'links') &&
														!(kind === 'card' && blockOptions(section).frame === 'bleed') &&
														'px-4 pt-6 pb-8 lg:px-10',
												kind === 'text' && 'text-section pt-6 pb-8',
												kind === 'list' && !ed.contentOnly && 'pt-6 pb-4',
												look.hidden && 'outline-base-400 outline-1 outline-dashed',
												(look.width ?? section.style?.width) === 'narrow' &&
													'mx-auto w-full max-w-xl',
												!ed.contentOnly && 'scroll-mt-24 outline-1 outline-transparent',
												current && 'outline-base-400! dark:outline-base-600! outline-dashed',
												ed.selected === section.id && 'outline-accent-600! dark:outline-accent-400!'
											]}
											onclick={(event) => {
												event.stopPropagation();
												if (ed.selected) ed.select(null);
												ed.currentId = section.id;
											}}
										>
											{#if remaining}<p
													data-template-examples
													class="bg-base-100 text-base-700 dark:bg-base-800 dark:text-base-200 relative mx-auto my-2 w-fit max-w-[90%] rounded-lg px-2 py-1 text-center text-xs wrap-anywhere"
												>
													Review examples: {remaining}
												</p>{/if}
											{#if photo}
												{@const image = ed.find(photo.leaf.id)?.node}
												<PhotoPaper {photo}>
													{#if image}<InlineCrop {ed} node={image} placement="feature" />{/if}
												</PhotoPaper>
											{/if}
											{#if !ed.contentOnly}
												<SectionHandle
													{ed}
													{section}
													{current}
													{touch}
													stacked={kind === 'split' && split.stacked(section.id)}
													hidden={!!look.hidden}
													insert={(before) => add('sections', section, before)}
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
												<!-- A Canvas keeps its own camera and history: a new one for another page. -->
												{#key kind === 'canvas' ? `${ed.open}:${section.id}` : section.id}
													<Canvas
														bind:this={grids[section.id]}
														{ed}
														{section}
														{leaves}
														{touch}
														{onslot}
														{onkey}
													/>
												{/key}
											{:else if layout.canvas === 'Text'}
												{@const data = leaves.get(section.id)?.item.cardData}
												<Prose
													size="md"
													class={[
														textAlignClasses[data?.textAlign],
														data?.textSize ? textSizeClasses[data.textSize] : undefined
													]}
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
												</Prose>
											{:else}
												{@const feed = readFeed(section)}
												{@const shown = feed
													? leaves.get(section.id)
													: views[ed.open]?.atmo.sections.find((node) => node.id === section.id)}
												{@const message =
													feed && shown?.type === 'leaf' ? feedMessage(shown) : undefined}
												{@const sample = owner && !ed.page.cid && message && sampleRows(section)}
												{#if sample && shown?.type === 'leaf' && feed}
													<div class="mb-2 flex items-center justify-center gap-2 text-xs">
														<span data-template-sample>
															{sample[0]?.kind === 'post' ? 'Example posts' : 'Example articles'} · Not
															published
														</span>
														<Button
															size="sm"
															variant="secondary"
															onclick={() => ed.openFeed(feed, section)}
														>
															Edit feed
														</Button>
													</div>
													<div inert>
														<Section
															node={{ ...shown, body: { kind: 'list', entries: sample } }}
															isMobile={device === 'phone'}
														/>
													</div>
												{:else if shown && shown.type !== 'profile' && !message}
													<div inert><Section node={shown} isMobile={device === 'phone'} /></div>
												{:else if feed}
													<FeedRow
														{feed}
														{message}
														guest={!!guest}
														edit={() => ed.openFeed(feed, section)}
													/>
												{:else}
													<p class="text-base-500 py-8 text-center text-sm">
														Made in another app. It stays as it is.
													</p>
												{/if}
											{/if}
											{#if !ed.contentOnly && (kind === 'canvas' || kind === 'marquee')}
												<Button
													size="sm"
													variant="ghost"
													data-free
													class="mx-auto mt-2 flex gap-1"
													onclick={(event) => {
														event.stopPropagation();
														addLocal(section);
													}}
												>
													<Icon img={Plus} size={15} />Add content
												</Button>
											{/if}
										</section>
									</SectionFrame>
								{/if}
							{/each}
							{#if !ed.content.length && !ed.preview && !ed.contentOnly}
								<div
									data-empty-page
									class="relative mx-4 mt-8 grid min-h-44 place-items-center rounded-xl border border-dashed border-current/20"
								>
									<Button variant="ghost" onclick={() => add('elements')}>
										<Icon img={Plus} size={16} />Add content
									</Button>
								</div>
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
				profile={draft.profile}
				binding={bindingView(draft.node)}
				creating={!draft.node}
				section={draft.section}
				publications={ed.publications}
				owner={guest ? undefined : data.handle}
				ownerDid={guest ? undefined : initial.did}
				oncancel={() => {
					ed.feedDraft = undefined;
					ed.endAdd();
				}}
				onsave={(feed) => {
					if (draft.node) {
						const error = ed.editFeed(draft.node, feed);
						if (error) return error;
					} else if (draft.section) {
						if (!ed.addList(feed)) return 'Could not add this section.';
					} else {
						const result = ed.addFeedRow(feed);
						if ('error' in result) return result.error;
					}
					ed.feedDraft = undefined;
					ed.endAdd();
					void tick().then(focusAdded);
				}}
			/>
		{/if}

		{#if selected && !isSticker(selected) && !isSectionPhoto(selected)}
			<Sheet
				bind:open={() => ed.settingsOpen && !!anchor, (value) => (ed.settingsOpen = value)}
				onCloseAutoFocus={closeFocus}
				title={imageTools && !contextCard ? 'Edit image' : ed.nameOf(selected)}
				{anchor}
				toggleAnchor={!!selectedCard}
				side={selectedCard ? cardSide(anchor) : 'bottom'}
				align="start"
			>
				{#key selected.id}
					{#if contextCard === selected.id}<CardTransfer {ed} id={selected.id} />
					{:else}
						{#if imageTools}<div class="mb-4">{@render imageTools()}</div>{/if}
						<Settings
							{ed}
							node={selected}
							{touch}
							{split}
							onCanvas
							structure={!selectedCard && !ed.contentOnly}
						/>{/if}
				{/key}
			</Sheet>
		{/if}

		{#if !ed.preview && !ed.contentOnly}
			{#if canBrowse && !sidebar && !adding && !ed.settingsOpen && !ed.insertion}
				<div class="floating floating-templates pointer-events-none fixed z-30">
					<FloatingControl fromLeft>
						<Button
							bind:ref={templatesButton}
							variant="secondary"
							class="min-h-11 rounded-full shadow-md"
							onclick={browse}
						>
							<Icon img={LayoutTemplate} size={17} /> Templates
						</Button>
					</FloatingControl>
				</div>
			{/if}
			<div class="floating floating-add pointer-events-none fixed z-30">
				<AddButton
					bind:ref={plus}
					onchoose={add}
					active={!!adding}
					onclose={() => {
						adding = null;
						ed.endAdd();
					}}
				/>
			</div>
			<Modal title="Quick guide" bind:open={helpOpen}>
				<Guide {ed} guest={!!guest} {styled} {previewed} go={guide} />
			</Modal>
		{/if}

		<Sheet
			bind:open={
				() => !!adding && !!plus,
				(value) => {
					if (!value && adding) {
						adding = null;
						ed.endAdd();
					}
				}
			}
			title={adding === 'sections' ? 'Add' : titles[adding ?? 'elements']}
			anchor={plus}
			toggleAnchor
			side="top"
			align="end"
			full={adding !== 'sticker'}
			onCloseAutoFocus={closeFocus}
			class={adding === 'sticker'
				? 'w-80'
				: 'flex h-[min(40rem,calc(100dvh-10rem))] max-h-[calc(100dvh-10rem)] w-[32rem] flex-col'}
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
					onchoose={add}
					onpick={pick}
					onphotos={() => chooseImages(true)}
					onlayout={insertLayout}
					onlift={lift}
					initialApp={appDrop?.target === ed.insertion ? appDrop : undefined}
					onclose={() => {
						adding = null;
						ed.endAdd();
					}}
					ondone={() => {
						added = true;
						adding = null;
						if (!ed.feedDraft) ed.endAdd();
					}}
				/>
			{/if}
		</Sheet>

		{#if ed.note && !firstPublish}
			<div
				role="status"
				class="rounded-panel border-base-300 bg-base-50 dark:border-base-800 dark:bg-base-900 fixed top-16 left-1/2 z-50 flex w-max max-w-[94vw] -translate-x-1/2 items-center gap-3 border py-2 pr-2 pl-4 text-sm shadow-sm"
			>
				{ed.note.text}
				{#if ed.note.text === 'Changes published' && publicAddress}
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
			description={ed.partialPublish && !ed.unpublished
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
			{opening}
			problem={trialProblem}
			onimport={() => useTrial()}
			onredo={ed.snap.canRedo ? () => ed.redo() : undefined}
			gift={!!guest && !guest.failed && !ed.projects}
			takeIntent={() => {
				const pending = intent;
				intent = undefined;
				return pristine() ? pending : undefined;
			}}
			handle={guest ? undefined : site.handle}
			onpick={startTemplate}
		/>
	{:else}<p role="status" class="p-12 text-center text-sm">Opening your page…</p>{/if}
	{#if guest && restored && !guest.failed && !ed.projects}<LayoutGift {ed} />{/if}
</div>
{#if browsing && (guestDraft || ownerBrowse)}
	<GuestTemplates {ed} draft={guestDraft ?? ownerDraft} />
{:else if original && audition}
	<DesignPicker
		current={original}
		stored={designStored}
		bind:choice={() => audition!, (value) => (audition = value)}
		finish={finishDesign}
	/>
{/if}

<style>
	[data-designing] {
		overflow-anchor: none;
	}
	/* Keep the grid and media at their real width while out of the document flow. */
	.browsing {
		position: fixed;
		inset: 0;
		overflow: hidden;
		visibility: hidden;
	}
	.editor-header.hidden {
		display: none;
	}
	[data-page-editor] {
		--atmo-nav-top: calc(3.5rem + env(safe-area-inset-top));
	}
	.editor-header {
		--gutter: clamp(6px, 2vw, 16px);
		height: var(--atmo-nav-top);
		padding-top: env(safe-area-inset-top);
		padding-left: max(var(--gutter), env(safe-area-inset-left));
		padding-right: max(var(--gutter), env(safe-area-inset-right));
	}
	.floating {
		--edge: clamp(1rem, 3vw, 1.5rem);
		bottom: calc(var(--edge) + env(safe-area-inset-bottom));
	}
	.floating-add {
		right: calc(var(--edge) + env(safe-area-inset-right));
	}
	.floating-templates {
		left: calc(var(--edge) + env(safe-area-inset-left));
	}
	/* Keep hit testing on the canvas while dragging or resizing through this corner. */
	main:active ~ .floating-templates :global(*) {
		pointer-events: none;
	}
	main :global([data-node]) {
		scroll-margin-block: calc(var(--atmo-nav-top) + 1.5rem) calc(5rem + env(safe-area-inset-bottom));
	}
	@media (width < 48rem) {
		.editor-header :global(button) {
			min-height: 42px;
		}
		.editor-header :global([role='radio']) {
			display: grid;
			place-items: center;
		}
		.editor-header :global(button[aria-label]) {
			width: 44px;
			min-width: 0;
			flex-shrink: 1;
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
				.media-tools .actions button[title='Delete']
			)
		) {
		display: none;
	}
	/* A layout targets the section boundary, never the grid cells underneath. */
	main :global(section[data-drop-side] [data-transfer-grid]) {
		pointer-events: none;
	}
	main
		:global(
			section:is([data-drop-side], [data-transfer])
				:is([data-section-handle], [data-free], [data-seam])
		) {
		visibility: hidden;
	}
	main :global(section[data-transfer])::before {
		content: '';
		position: absolute;
		inset: 0;
		border: 2px solid var(--accent-600);
		border-radius: 1.25rem;
		pointer-events: none;
		z-index: 20;
	}
	main :global(section[data-transfer])::after {
		content: attr(data-transfer);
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
	/* The footprint the card will take: its cell less the gutter, as the grid draws cards. */
	main :global(section[data-transfer] [data-transfer-grid])::after {
		content: '';
		position: absolute;
		pointer-events: none;
		z-index: 20;
		left: calc(var(--drop-x) + var(--drop-m, 0px));
		top: calc(var(--drop-y) + var(--drop-m, 0px));
		width: calc(var(--drop-w) - 2 * var(--drop-m, 0px));
		height: calc(var(--drop-h) - 2 * var(--drop-m, 0px));
		border: 2px dashed var(--accent-600);
		border-radius: var(--radius-card, 1rem);
		background: color-mix(in srgb, var(--accent-500) 12%, transparent);
	}
	main :global([data-transfer] .canvas-frame)::after {
		content: '';
		position: absolute;
		z-index: 30;
		pointer-events: none;
		left: var(--drop-x);
		top: var(--drop-y);
		translate: -50% -50%;
		width: 1.25rem;
		height: 1.25rem;
		border-radius: 100%;
		border: 3px solid var(--accent-600);
		background: white;
	}
	main :global([data-drop-side])::after {
		content: '';
		position: absolute;
		z-index: 30;
		pointer-events: none;
		left: 0;
		right: 0;
		height: 4px;
		top: -2px;
		border-radius: 1rem;
		background: var(--accent-600);
	}
	main :global([data-drop-side='after'])::after {
		top: calc(100% - 2px);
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
		/* Press the glyph, not the hit target or its popover anchor. */
		.editor-header :global(button > svg),
		[data-editing] :global(:is([data-settings-button], [data-remove], .card-action) > svg) {
			transition: scale 130ms ease-out;
		}
		.editor-header :global(button:active > svg),
		[data-editing] :global(:is([data-settings-button], [data-remove], .card-action):active > svg) {
			scale: 0.9;
			transition-duration: 80ms;
		}
	}
	@media (width < 48rem), (pointer: coarse) {
		main:has(:global(:is(input:not([type='file']), textarea, [contenteditable='true']):focus))
			~ .floating {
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
