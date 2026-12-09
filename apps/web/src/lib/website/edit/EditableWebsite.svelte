<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import { toast } from '#lib/components/ui/toast.ts';
	import { checkAndUploadImage, getImage } from '#lib/helpers/images.ts';
	import { createEmptyCard, scrollToItem } from '#lib/helpers/items.ts';
	import { getHideProfileSection, getProfilePosition, getName } from '#lib/helpers/website.ts';
	import { savePage } from '#lib/helpers/save.ts';
	import { validateLink } from '#lib/helpers/links.ts';
	import { isTyping } from '#lib/helpers/utils.ts';
	import EditableProfile from './EditableProfile.svelte';
	import MadeWithBlento from '#lib/website/view/MadeWithBlento.svelte';
	import type { Item, WebsiteData } from '../../types';
	import { innerWidth } from 'svelte/reactivity/window';
	import { AllCardDefinitions, CardDefinitionsByType } from '../../cards';
	import { tick, type Component } from 'svelte';
	import type { CardDefinition, CreationModalComponentProps } from '../../cards/types';
	import { dev } from '$app/env';
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import {
		setIsCoarse,
		setIsMobile,
		setIsRealMobile,
		setSelectedCardId,
		setSelectCard,
		setToggleCardSettings
	} from '../data/context';
	import ContextProvider from '../view/ContextProvider.svelte';
	import Head from '../view/Head.svelte';
	import SettingsOverlay from '../settings/SettingsOverlay.svelte';
	import SettingsSidebar from './SettingsSidebar.svelte';
	import EditTopBar from './EditTopBar.svelte';
	import MobileSelectionBar from './MobileSelectionBar.svelte';
	import SaveModal from './SaveModal.svelte';
	import StartHere from './StartHere.svelte';
	import { user } from '#lib/atproto/index.ts';
	import { launchConfetti } from '@atmo-dev/kit';
	import * as TID from '@atcute/tid';

	import { createImageCard, createVideoCard } from '../data/file-processing';
	import CardCommand from '#lib/components/card-command/CardCommand.svelte';
	import ImageViewerProvider from '#lib/components/image-viewer/ImageViewerProvider.svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { shouldMirror, mirrorLayout, fixCollisions, compactItems } from '#lib/layout/index.ts';
	import { SectionComponents } from '#lib/sections/index.ts';
	import EditingGridSection from '#lib/sections/GridSection/EditingGridSection.svelte';
	import { addItemToGridSection } from '#lib/sections/GridSection/add-item.ts';
	import type { SectionRecord } from '#lib/types.ts';
	import MobileWarningModal from '#lib/components/modals/MobileWarningModal.svelte';

	let {
		data
	}: {
		data: WebsiteData & { storedAtmoSite?: boolean };
	} = $props();

	// Check if floating login button will be visible (to hide MadeWithBlento)
	const showLoginOnEditPage = $derived(!user.isLoggedIn);

	const ogImageUrl = $derived.by(() => {
		const v = data.updatedAt ? `?v=${data.updatedAt}` : '';
		return `${PUBLIC_DOMAIN}/${data.did}/og-new.png${v}`;
	});

	// Snapshot the original cards so savePage can detect deletions.
	// Sections are read-only: cards can only be edited in grid sections, and sections are never
	// added, removed or reordered.
	// svelte-ignore state_referenced_locally
	const originalCards: Item[] = structuredClone(data.cards);

	// svelte-ignore state_referenced_locally
	let items: Item[] = $state(data.cards);
	// svelte-ignore state_referenced_locally
	const sections: SectionRecord[] = data.sections.toSorted((a, b) => a.index - b.index);
	// Cards can only live in a grid. A page without one (only a hero) gets one after its last
	// section, so that a new card has somewhere to go; it is stored with the next save.
	if (!sections.some((s) => s.sectionType === 'grid')) {
		sections.push({
			id: TID.now(),
			sectionType: 'grid',
			// svelte-ignore state_referenced_locally
			page: data.page,
			index: (sections.at(-1)?.index ?? -1) + 1,
			sectionData: {},
			version: 1
		});
	}
	const gridSectionIds = sections.filter((s) => s.sectionType === 'grid').map((s) => s.id);

	// svelte-ignore state_referenced_locally
	let publication = $state(JSON.stringify(data.publication));

	// svelte-ignore state_referenced_locally
	let savedItemsSnapshot = JSON.stringify(data.cards);

	// svelte-ignore state_referenced_locally
	let savedPronouns = $state(JSON.stringify(data.pronounsRecord));

	let hasUnsavedChanges = $state(false);

	// Detect card content and publication changes (e.g. sidebar edits)
	// The guard ensures JSON.stringify only runs while no changes are detected yet.
	// Once hasUnsavedChanges is true, Svelte still fires this effect on item mutations
	// but the early return makes it effectively free.
	$effect(() => {
		if (hasUnsavedChanges) return;
		if (
			JSON.stringify(items) !== savedItemsSnapshot ||
			JSON.stringify(data.publication) !== publication ||
			JSON.stringify(data.pronounsRecord) !== savedPronouns
		) {
			hasUnsavedChanges = true;
		}
	});

	let gridRefs = new SvelteMap<string, HTMLDivElement>();

	let showingMobileView = $state(false);
	let isRealMobile = $derived((innerWidth.current ?? 1000) < 1024);
	let isMobile = $derived(showingMobileView || isRealMobile);
	let showMobileWarning = $state((innerWidth.current ?? 1000) < 1024);

	setIsMobile(() => isMobile);
	setIsRealMobile(() => isRealMobile);

	// svelte-ignore state_referenced_locally
	let editedOn = $state(data.publication.preferences?.editedOn ?? 0);

	let layoutMode = $derived(data.publication.preferences?.layoutMode);

	function onLayoutChanged() {
		hasUnsavedChanges = true;
		// Set the bit for the current layout: desktop=1, mobile=2
		editedOn = editedOn | (isMobile ? 2 : 1);
		if (shouldMirror(editedOn, layoutMode, isMobile)) {
			mirrorLayout(items, isMobile);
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
		if (selectedCardId === id) {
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
		onLayoutChanged();
	}

	function deleteSelectedCard() {
		const card = selectedCard;
		if (!card) return;
		items = items.filter((it) => it !== card);
		const rest = items.filter((it) => it.sectionId === card.sectionId);
		compactItems(rest, false);
		compactItems(rest, true);
		deselect();
		onLayoutChanged();
	}

	let gridContainer = $derived(activeSectionId ? gridRefs.get(activeSectionId) : undefined);

	function requestAddCard() {
		showCardCommand = true;
	}

	function newCard(type: string = 'link', cardData?: any) {
		selectedCardId = null;

		let item = createEmptyCard(data.page, activeSectionId);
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
		const ref = item.sectionId ? gridRefs.get(item.sectionId) : gridContainer;
		items = addItemToGridSection(item, items, { gridRef: ref, isMobile });
		onLayoutChanged();
		return ref;
	}

	async function createFileCards(files: File[]): Promise<Item[]> {
		const cards: Item[] = [];
		for (const file of files) {
			if (file.type.startsWith('video/')) {
				cards.push(createVideoCard(file, data.page));
			} else {
				cards.push(await createImageCard(file, data.page));
			}
		}
		return cards;
	}

	async function saveNewItem() {
		if (!newItem.item) return;
		const item = newItem.item;
		const ref = addItem(item);

		newItem = {};
		// Select the new card: its controls show, and a text card can be typed into at once.
		selectedCardId = item.id;

		await tick();
		cleanupDialogArtifacts();

		scrollToItem(item, isMobile, ref);
	}

	let isSaving = $state(false);
	let showSaveModal = $state(false);
	let saveSuccess = $state(false);

	let newItem: { modal?: Component<CreationModalComponentProps>; item?: Item } = $state({});

	async function save() {
		isSaving = true;
		saveSuccess = false;
		showSaveModal = true;

		try {
			// Upload profile icon if changed
			if (data.publication?.icon) {
				await checkAndUploadImage(data.publication, 'icon');
			}

			// Persist layout editing state
			data.publication.preferences ??= {};
			data.publication.preferences.editedOn = editedOn;

			data.sections = sections;
			await savePage(data, items, originalCards);

			publication = JSON.stringify(data.publication);
			savedPronouns = JSON.stringify(data.pronounsRecord);

			savedItemsSnapshot = JSON.stringify(items);
			hasUnsavedChanges = false;

			saveSuccess = true;

			launchConfetti();
		} catch (error) {
			console.error(error);
			showSaveModal = false;
			toast.error(error instanceof Error ? error.message : 'Error saving page!');
		} finally {
			isSaving = false;
		}
	}

	function addLink(url: string, specificCardDef?: CardDefinition) {
		let link = validateLink(url);
		if (!link) {
			toast.error('invalid link');
			return;
		}
		let item = createEmptyCard(data.page, activeSectionId);

		if (specificCardDef?.onUrlHandler?.(link, item)) {
			item.cardType = specificCardDef.type;
			newItem.item = item;
			saveNewItem();
			toast(specificCardDef.name + ' added!');
			return;
		}

		for (const cardDef of AllCardDefinitions.toSorted(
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
		const social = createEmptyCard(data.page, activeSectionId);
		const socialDef = CardDefinitionsByType['bigsocial'];
		socialDef?.createNew?.(social);
		if (socialDef?.onUrlHandler?.(`https://bsky.app/profile/${actor}`, social)) {
			social.cardType = socialDef.type;
			addItem(social);
		}

		const post = createEmptyCard(data.page, activeSectionId);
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
		if (isTyping()) return;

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

{#snippet startHere()}
	<StartHere onadd={addCardOfType} onmore={requestAddCard} onstarter={addStarterCards} />
{/snippet}

<EditTopBar {data} bind:showingMobileView bind:isSaving {hasUnsavedChanges} {save} />

<SettingsOverlay bind:data />

<ContextProvider {data} isEditing={true}>
	<ImageViewerProvider />
	<CardCommand
		bind:open={showCardCommand}
		onselect={addCardOfType}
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
		open={cardSettingsOpen}
		item={selectedCard}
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

	{#if data.storedAtmoSite}
		<!-- The site renders from page.atmo.site/self; what this editor saves does not show on it. -->
		<p
			role="status"
			data-stored-atmo-site
			class="bg-accent-50 dark:bg-accent-950 text-accent-900 dark:text-accent-100 fixed inset-x-0 top-13 z-30 px-4 py-2 text-center text-sm"
		>
			Your page is stored in the new format now. Changes you save here won't show on it.
		</p>
	{/if}

	<div
		class={[
			'group/wrapper @container/wrapper relative w-full overflow-x-hidden',
			data.storedAtmoSite ? 'pt-24' : 'pt-14',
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
					{#if section.sectionType === 'grid'}
						<EditingGridSection
							{section}
							bind:items
							{isMobile}
							{selectedCardId}
							{isCoarse}
							onrefchange={(el) => {
								if (el) gridRefs.set(section.id, el);
								else gridRefs.delete(section.id);
							}}
							onlayoutchange={onLayoutChanged}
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
						/>
					{:else if SectionComponents[section.sectionType]}
						{@const Section = SectionComponents[section.sectionType]}
						<!-- Other section types (hero) are read-only in the editor. -->
						<div inert>
							<Section
								{section}
								items={items.filter((c) => c.sectionId === section.id)}
								{isMobile}
							/>
						</div>
					{/if}
				{/each}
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
