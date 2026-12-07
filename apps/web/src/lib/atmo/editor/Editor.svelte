<script lang="ts">
	/**
	 * The Bento editor on `page.atmo` (docs/phase-2.md, "The editor's four modes"). What it holds
	 * and saves is the site record and the page's tree (`doc`). Every card of a grid is a live view
	 * over its node (`document.svelte.ts`): moving, resizing and recolouring write the node at once,
	 * and a card's settings are written into its node fields by the card's kind (`kinds.ts`). The
	 * site settings and the profile are written by `tree.ts`. Nothing else in the tree is touched.
	 */
	import { toast } from '#lib/components/ui/toast.ts';
	import { checkAndUploadImage, getImage } from '#lib/helpers/images.ts';
	import { createEmptyCard, scrollToItem } from '#lib/helpers/items.ts';
	import { getHideProfileSection, getProfilePosition, getName } from '#lib/helpers/website.ts';
	import { validateLink } from '#lib/helpers/links.ts';
	import { isTyping } from '#lib/helpers/utils.ts';
	import EditableProfile from '#lib/website/edit/EditableProfile.svelte';
	import type { Item, PronounsRecord, WebsiteData } from '#lib/types.ts';
	import { innerWidth } from 'svelte/reactivity/window';
	import { AllCardDefinitions, CardDefinitionsByType } from '#lib/cards/index.ts';
	import { tick, untrack, type Component } from 'svelte';
	import type { CardDefinition, CreationModalComponentProps } from '#lib/cards/types.ts';
	import { dev } from '$app/env';
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import {
		setIsCoarse,
		setIsMobile,
		setIsRealMobile,
		setSelectedCardId,
		setSelectCard,
		setToggleCardSettings
	} from '#lib/website/data/context.ts';
	import ContextProvider from '#lib/website/view/ContextProvider.svelte';
	import Head from '#lib/website/view/Head.svelte';
	import SettingsOverlay from '#lib/website/settings/SettingsOverlay.svelte';
	import SettingsSidebar from '#lib/website/edit/SettingsSidebar.svelte';
	import EditTopBar from '#lib/website/edit/EditTopBar.svelte';
	import MobileSelectionBar from '#lib/website/edit/MobileSelectionBar.svelte';
	import SaveModal from '#lib/website/edit/SaveModal.svelte';
	import StartHere from '#lib/website/edit/StartHere.svelte';
	import { putRecord, user } from '#lib/atproto/index.ts';
	import { launchConfetti } from '@atmo-dev/kit';
	import { browserIO } from '../write/io.ts';
	import { markStored, saveSite } from '../write/save.ts';
	import { WriteError } from '../write/tasks.ts';

	import { createImageCard, createVideoCard } from '#lib/website/data/file-processing.ts';
	import CardCommand from '#lib/components/card-command/CardCommand.svelte';
	import ImageViewerProvider from '#lib/components/image-viewer/ImageViewerProvider.svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { shouldMirror, mirrorLayout, fixCollisions, compactItems } from '#lib/layout/index.ts';
	import EditingGridSection from '#lib/sections/GridSection/EditingGridSection.svelte';
	import { addItemToGridSection } from '#lib/sections/GridSection/add-item.ts';
	import MobileWarningModal from '#lib/components/modals/MobileWarningModal.svelte';
	import { detectPlatform, platformsData } from '#lib/cards/social/BigSocialCard/index.ts';
	import type { AtmoView, Leaf, ViewNode } from '../types.ts';
	import Body from '../view/Body.svelte';
	import Section from '../view/Section.svelte';
	import { editedOnOf } from './arrangements.ts';
	import { isOffered } from './cards.ts';
	import { pronounsToWrite } from './pronouns.ts';
	import { NodeCard, PageCards, type CardContext, type Draft } from './document.svelte.ts';
	import { sectionEditors } from './sections.ts';
	import {
		bentoGrids,
		ensureGrid,
		readSettings,
		sectionsOf,
		writeSettings,
		type EditorDoc,
		type SiteSettings
	} from './tree.ts';

	let {
		data: loaded
	}: {
		data: WebsiteData & {
			atmo: AtmoView;
			editor: EditorDoc;
			editorPds?: string;
			atmoWrite?: boolean;
		};
	} = $props();

	// The document: plain records, written into by `sync` and `writeSettings`, read by the save.
	// svelte-ignore state_referenced_locally
	const doc: EditorDoc = structuredClone(loaded.editor);
	const page = doc.pages[0];
	// What is stored already is only written again when it changed.
	markStored(doc);
	// svelte-ignore state_referenced_locally
	const view = loaded.atmo;

	// Cards can only live in a grid. A Bento page without one gets one, stored with the next
	// save; a page of another kind (links, sections) is not given a grid it never had.
	const others = sectionsOf(page.value).filter(
		(node) =>
			(node.content as { $type?: string } | undefined)?.$type !== 'page.atmo.content#profile'
	);
	if ((page.value.preset ?? 'bento') === 'bento' || others.length === 0) ensureGrid(page.value);

	const cardContext: CardContext = {
		did: doc.did,
		platformHex: (platform) => platformsData[platform]?.hex,
		detectPlatform,
		known: (type) => type in CardDefinitionsByType
	};
	const pageCards = new PageCards(doc, page, cardContext);
	const opened = pageCards.open();

	// The cards of every editable grid; a new card is a plain `Item` until its node exists.
	let items: Item[] = $state(opened);
	const nodeCard = (item: Item | null) => (item instanceof NodeCard ? item : null);
	/** Unknown content: shown as the renderer shows it, moved and removed only. */
	const isLocked = (item: Item) => nodeCard(item)?.editable === false;
	/** Shown as the published page shows it rather than by its card component. */
	const drawnAsPage = (item: Item) => !!nodeCard(item)?.drawnAsPage;
	const gridSectionIds = bentoGrids(page.value).map((node) => node.id);
	const canAddCards = gridSectionIds.length > 0;

	// Identity, colours and the profile section in the shape the shared components edit.
	let settings: SiteSettings = readSettings(doc, page);
	// svelte-ignore state_referenced_locally
	let data: WebsiteData = $state({
		...loaded,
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

	const serialize = () => JSON.stringify([doc.site.value, page.value, doc.todo]);
	let saved = serialize();
	// svelte-ignore state_referenced_locally
	let savedPronouns = JSON.stringify(loaded.pronounsRecord);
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
		untrack(commit);
	});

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
	const sections = sectionsOf(page.value)
		.filter((node) => gridSectionIds.includes(node.id) || readonlySections.has(node.id))
		.map((node) => ({
			id: node.id,
			grid: gridSectionIds.includes(node.id),
			editor: sectionEditors.find((editor) => editor.edits(node))
		}));

	let gridRefs = new SvelteMap<string, HTMLDivElement>();

	let showingMobileView = $state(false);
	let isRealMobile = $derived((innerWidth.current ?? 1000) < 1024);
	let isMobile = $derived(showingMobileView || isRealMobile);
	let showMobileWarning = $state((innerWidth.current ?? 1000) < 1024);

	setIsMobile(() => isMobile);
	setIsRealMobile(() => isRealMobile);

	// Which arrangement leads, per grid, read from the layout itself (arrangements.ts).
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
	let activeSectionId = $state(gridSectionIds[0]);

	setSelectedCardId(() => selectedCardId);
	setSelectCard((id: string | null) => {
		selectedCardId = id;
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
		items = items.filter((it) => it !== card);
		const rest = items.filter((it) => it.sectionId === card.sectionId);
		compactItems(rest, false);
		compactItems(rest, true);
		deselect();
		onLayoutChanged(card.sectionId);
	}

	let gridContainer = $derived(activeSectionId ? gridRefs.get(activeSectionId) : undefined);

	function requestAddCard() {
		showCardCommand = true;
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
	let showSaveModal = $state(false);
	let saveSuccess = $state(false);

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
		isSaving = true;
		saveSuccess = false;
		showSaveModal = true;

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

			saved = serialize();
			savedPronouns = JSON.stringify(data.pronounsRecord);
			reopen(
				items.filter(
					(item) => !nodeCard(item)?.node && unfinished.some((draft) => draft.id === item.id)
				)
			);
			commit();
			saveSuccess = true;
			launchConfetti();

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
			showSaveModal = false;
			const detail = error instanceof WriteError ? error.details[0] : undefined;
			const message =
				error instanceof Error
					? `${error.message}${detail ? ` (${detail})` : ''}`
					: 'Error saving page!';
			if (error instanceof WriteError && error.kind === 'conflict') {
				// Nothing was written; the way on is to load what is stored now.
				toast.error(message, {
					duration: Infinity,
					action: { label: 'Reload', onClick: reloadStored }
				});
			} else {
				toast.error(message);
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
		if (e.key === 'Escape' && selectedCardId) deselect();
	}}
	onpaste={(event) => {
		if (isTyping() || !canAddCards) return;

		const text = event.clipboardData?.getData('text/plain');
		const link = validateLink(text, false);
		if (!link) return;

		addLink(link);
	}}
></svelte:body>

<Head
	favicon={getImage(data.publication, data.did, 'icon') || data.profile.avatar}
	title={getName(data)}
	image={ogImageUrl}
	accentColor={data.publication?.preferences?.accentColor}
	baseColor={data.publication?.preferences?.baseColor}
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

<EditTopBar {data} bind:showingMobileView bind:isSaving {hasUnsavedChanges} {save} />

<!-- No layout mode in page.atmo. The Domain tab offers the free address only; it is stored as the
     site's canonicalUrl with the next save. -->
<SettingsOverlay bind:data hide={['layout']} atmo={loaded.atmoWrite} atmoEditor />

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

	<SaveModal
		bind:open={showSaveModal}
		success={saveSuccess}
		handle={data.profile?.handle ?? data.handle}
		did={data.did}
	/>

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

	<MobileWarningModal bind:showMobileWarning />

	<div
		data-atmo-editor={doc.migrated ? 'stored' : 'converted'}
		class={[
			'group/wrapper @container/wrapper relative w-full overflow-x-hidden pt-14',
			showingMobileView
				? 'bg-base-50 dark:bg-base-900 my-4 min-h-[calc(100dvh-2em)] overflow-hidden rounded-2xl lg:mx-auto lg:w-90'
				: ''
		]}
	>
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
				(!getHideProfileSection(data) && getProfilePosition(data) === 'side') || cardSettingsOpen
					? '@5xl/wrapper:grid @5xl/wrapper:max-w-7xl @5xl/wrapper:grid-cols-4'
					: '@5xl/wrapper:max-w-4xl'
			]}
		>
			<div class="pointer-events-none"></div>
			<div class="@5xl/wrapper:col-start-2 @5xl/wrapper:-col-end-1">
				{#each sections as section (section.id)}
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
							}}
							empty={items.length === 0 ? startHere : undefined}
							isReadonly={(item) => isLocked(item) || drawnAsPage(item)}
							{readonlyCard}
						/>
					{:else if section.editor}
						<section.editor.component node={section.id} {doc} {page} {isMobile} />
					{:else}
						<!-- Sections this editor does not edit yet are shown as published and kept as stored. -->
						<div inert data-atmo-readonly={section.id}>
							<Section
								node={readonlySections.get(section.id) as Exclude<ViewNode, { type: 'profile' }>}
								{isMobile}
							/>
						</div>
					{/if}
				{/each}
				<!-- Room to scroll the last cards above the add button, or above the settings sheet. -->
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

	{#if canAddCards && (dev || (user.isLoggedIn && user.profile?.did === data.did))}
		<button
			type="button"
			onclick={() => requestAddCard()}
			class={[
				'bg-accent-500 hover:bg-accent-600 focus-visible:outline-accent-500 fixed right-4 bottom-4 z-30 flex cursor-pointer items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2',
				cardSettingsOpen && 'max-lg:hidden',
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
			Add Card
		</button>
	{/if}
</ContextProvider>
