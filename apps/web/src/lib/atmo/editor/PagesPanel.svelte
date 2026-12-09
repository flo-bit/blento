<script lang="ts">
	/**
	 * The pages of a site and its menu (docs/phase-2.md, PR 9): switch between pages, add, rename,
	 * move and delete them, pick the home page, decide which pages are in the menu and in what order,
	 * add outside links, and let a list's posts open on a page of the site. Writes into the editor's
	 * document through `pages.ts`; `onchange` tells the site editor it did.
	 */
	import { Button, Checkbox, Icon, IconButton, Input, Label } from '@atmo-dev/kit';
	import * as TID from '@atcute/tid';
	import ArrowDown from '@sketchyicons/svelte/icons/arrow-down';
	import ArrowUp from '@sketchyicons/svelte/icons/arrow-up';
	import ChevronDown from '@sketchyicons/svelte/icons/chevron-down';
	import ExternalLink from '@sketchyicons/svelte/icons/external-link';
	import File from '@sketchyicons/svelte/icons/file';
	import FileText from '@sketchyicons/svelte/icons/file-text';
	import House from '@sketchyicons/svelte/icons/house';
	import Plus from '@sketchyicons/svelte/icons/plus';
	import X from '@sketchyicons/svelte/icons/x';
	import SettingsSegmented from '#lib/cards/_settings/SettingsSegmented.svelte';
	import {
		addExternal,
		addPage,
		canNavigate,
		checkPath,
		cleanPath,
		companionsOf,
		deletePage,
		inNavigation,
		isHome,
		isItemPage,
		itemPageOf,
		PAGE_KINDS,
		linksTo,
		listsOpeningOn,
		moveNavigation,
		navigationOf,
		navPage,
		openPostsElsewhere,
		openPostsHere,
		postLists,
		readItemLook,
		removeNavigation,
		renameNavigation,
		setHome,
		setTitle,
		slugify,
		titleOf,
		toggleNavigation,
		writeItemLook
	} from './pages.ts';
	import type { EditorDoc, PageDoc } from './tree.ts';
	import { closesPanel, focusOnMount } from './ui/panel.svelte.ts';

	let {
		doc,
		current,
		revision,
		adding: startWithForm = false,
		onchange,
		onopen,
		onclose
	}: {
		doc: EditorDoc;
		/** The record key of the page being edited. */
		current: string;
		/** Raised by the site editor on every change, so this panel reads the document again. */
		revision: number;
		/** Open with the new page form. */
		adding?: boolean;
		onchange: () => void;
		onopen: (rkey: string) => void;
		onclose: () => void;
	} = $props();

	// A post page right after the page whose list opens on it; the home page first.
	const pages = $derived.by(() => {
		void revision;
		const items = doc.pages.filter((page) => isItemPage(page));
		const placed: PageDoc[] = [];
		const out: PageDoc[] = [];
		for (const page of doc.pages.filter((entry) => !isItemPage(entry))) {
			out.push(page);
			for (const item of items) {
				if (placed.includes(item)) continue;
				if (listsOpeningOn(doc, item).some((entry) => entry.page === page)) {
					out.push(item);
					placed.push(item);
				}
			}
		}
		return [...out, ...items.filter((item) => !placed.includes(item))];
	});
	const menu = $derived.by(() => {
		void revision;
		return navigationOf(doc);
	});

	let expanded: string | null = $state(null);
	let confirmDelete: string | null = $state(null);
	let pathDrafts: Record<string, string> = $state({});
	let pathErrors: Record<string, string | undefined> = $state({});

	function change(apply: () => void) {
		apply();
		onchange();
	}

	const shownPath = (page: PageDoc) =>
		isHome(doc, page) ? '/' : typeof page.value.path === 'string' ? page.value.path : '';

	function editPath(page: PageDoc, input: string) {
		pathDrafts[page.rkey] = input;
		const path = cleanPath(input);
		const check = checkPath(doc, path, { page, item: isItemPage(page) });
		pathErrors[page.rkey] = check.error;
		if (!check.error) change(() => (page.value.path = path));
	}

	// --- A new page ---------------------------------------------------------------------------

	// svelte-ignore state_referenced_locally
	let adding = $state(startWithForm);
	let newTitle = $state('');
	let newPath = $state('');
	let pathTouched = $state(false);
	let newKind = $state('bento');
	const newCheck = $derived.by(() => {
		void revision;
		return newPath ? checkPath(doc, cleanPath(newPath)) : { error: undefined };
	});

	function startAdding() {
		adding = true;
		newTitle = '';
		newPath = '';
		pathTouched = false;
		newKind = 'bento';
	}

	function add(event: SubmitEvent) {
		event.preventDefault();
		const path = cleanPath(newPath || slugify(newTitle));
		if (!newTitle.trim() || path === '/' || checkPath(doc, path).error) return;
		const page = addPage(
			doc,
			{ title: newTitle, path, kind: newKind },
			TID.now(),
			PAGE_KINDS.find((kind) => kind.id === newKind)?.posts ? TID.now() : undefined
		);
		adding = false;
		onchange();
		onopen(page.rkey);
	}

	// --- An outside link in the menu ----------------------------------------------------------

	let linking = $state(false);
	let linkLabel = $state('');
	let linkUrl = $state('');
	let linkError: string | undefined = $state();

	function addLink(event: SubmitEvent) {
		event.preventDefault();
		const error = addExternal(doc, linkLabel, linkUrl);
		linkError = error;
		if (error) return;
		linking = false;
		linkLabel = '';
		linkUrl = '';
		onchange();
	}

	function target(uri: string) {
		const page = navPage(doc, { label: '', uri });
		if (page) return shownPath(page);
		try {
			return new URL(uri).hostname.replace(/^www\./, '');
		} catch {
			return uri;
		}
	}

	const row =
		'flex w-full min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors';
	const muted = 'text-base-500 dark:text-base-400';
	const heading = 'text-base-500 dark:text-base-400 px-2.5 text-xs font-medium';

	let panel: HTMLElement | undefined = $state();
	let title: HTMLElement | undefined = $state();
	focusOnMount(
		() => panel,
		() => (startWithForm ? undefined : title)
	);
</script>

<svelte:window
	onkeydowncapture={(event) => {
		if (closesPanel(event)) onclose();
	}}
/>

<aside
	bind:this={panel}
	aria-label="Pages"
	class="border-base-200 dark:border-base-800 bg-base-50 dark:bg-base-950 fixed top-13 bottom-0 left-0 z-40 flex w-full flex-col overflow-y-auto border-r sm:w-88"
>
	<div class="flex items-center justify-between px-3 pt-3 pb-1">
		<h2 bind:this={title} tabindex="-1" class={[heading, 'focus:outline-none']}>Pages</h2>
		<IconButton label="Close pages" size="sm" variant="ghost" onclick={onclose}>
			<Icon img={X} size={16} />
		</IconButton>
	</div>

	<ul class="flex flex-col gap-0.5 px-2" data-atmo-pages>
		{#each pages as page (page.rkey)}
			{@const home = isHome(doc, page)}
			{@const item = isItemPage(page)}
			{@const open = expanded === page.rkey}
			<li data-page={page.rkey}>
				<div
					class={[
						'group flex items-center rounded-xl',
						page.rkey === current
							? 'bg-base-200/70 dark:bg-base-800/70'
							: 'hover:bg-base-100 dark:hover:bg-base-900'
					]}
				>
					<button
						type="button"
						class={[row, 'flex-1', item && 'cursor-default pl-7']}
						aria-current={page.rkey === current ? 'page' : undefined}
						onclick={() => (item ? (expanded = open ? null : page.rkey) : onopen(page.rkey))}
					>
						<Icon
							img={home ? House : item ? FileText : File}
							size={16}
							class="text-base-500 dark:text-base-400 shrink-0"
						/>
						<span class="text-base-900 dark:text-base-50 truncate font-medium">
							{titleOf(doc, page)}
						</span>
						<span class={[muted, 'ml-auto truncate font-mono text-xs']}>{shownPath(page)}</span>
					</button>
					<IconButton
						label={open ? `Close ${titleOf(doc, page)} settings` : `${titleOf(doc, page)} settings`}
						size="sm"
						variant="ghost"
						class="mr-1 shrink-0"
						aria-expanded={open}
						onclick={() => {
							expanded = open ? null : page.rkey;
							confirmDelete = null;
						}}
					>
						<Icon
							img={ChevronDown}
							size={16}
							class={['transition-transform', open && 'rotate-180']}
						/>
					</IconButton>
				</div>

				{#if open}
					<div class="flex flex-col gap-3 px-2.5 pt-2 pb-4">
						{#if !item}
							<div class="flex flex-col gap-1.5">
								<Label for="title-{page.rkey}">Title</Label>
								<Input
									id="title-{page.rkey}"
									value={typeof page.value.title === 'string' ? page.value.title : ''}
									placeholder={home ? 'Site name' : ''}
									maxlength={128}
									oninput={(event) =>
										change(() => setTitle(page, (event.currentTarget as HTMLInputElement).value))}
								/>
							</div>
						{/if}
						{#if !home}
							<div class="flex flex-col gap-1.5">
								<Label for="path-{page.rkey}">Address</Label>
								<Input
									id="path-{page.rkey}"
									class="font-mono"
									value={pathDrafts[page.rkey] ?? shownPath(page)}
									aria-invalid={!!pathErrors[page.rkey]}
									spellcheck={false}
									autocapitalize="off"
									oninput={(event) =>
										editPath(page, (event.currentTarget as HTMLInputElement).value)}
								/>
								{#if pathErrors[page.rkey]}
									<p class="text-accent-700 dark:text-accent-300 text-xs">
										{pathErrors[page.rkey]}
									</p>
								{/if}
							</div>
						{/if}

						{#if item}
							{@const look = readItemLook(page)}
							{@const used = listsOpeningOn(doc, page)}
							<p class={[muted, 'text-xs']}>
								Each post opens here{used.length
									? `, from ${[...new Set(used.map((entry) => titleOf(doc, entry.page)))].join(', ')}`
									: ''}.
							</p>
							<SettingsSegmented
								label="Width"
								options={[
									{ value: 'narrow', label: 'Narrow' },
									{ value: 'wide', label: 'Wide' }
								]}
								bind:value={
									() => look.width, (width) => change(() => writeItemLook(page, { ...look, width }))
								}
							/>
							<label class="flex items-center gap-2 text-sm">
								<Checkbox
									checked={look.profile}
									onchange={(event) =>
										change(() =>
											writeItemLook(page, {
												...look,
												profile: (event.currentTarget as HTMLInputElement).checked
											})
										)}
								/>
								Show profile above the post
							</label>
						{:else}
							{#if canNavigate(doc, page)}
								<label class="flex items-center gap-2 text-sm">
									<Checkbox
										checked={inNavigation(doc, page)}
										onchange={(event) =>
											change(() =>
												toggleNavigation(
													doc,
													page,
													(event.currentTarget as HTMLInputElement).checked
												)
											)}
									/>
									In the menu
								</label>
							{/if}
							{#each postLists(page) as list (list.id)}
								{@const itemPage = itemPageOf(doc, list)}
								<label class="flex items-start gap-2 text-sm">
									<Checkbox
										class="mt-0.5"
										checked={!!itemPage}
										onchange={(event) =>
											change(() => {
												if ((event.currentTarget as HTMLInputElement).checked) {
													openPostsHere(doc, page, list, TID.now());
												} else openPostsElsewhere(list);
											})}
									/>
									<span>
										Open {typeof list.label === 'string' ? `“${list.label}”` : 'posts'} on this site
										{#if itemPage}
											<span class={[muted, 'block font-mono text-xs']}>{itemPage.value.path}</span>
										{/if}
									</span>
								</label>
							{/each}
						{/if}

						{#if !home}
							<div class="flex flex-wrap gap-2 pt-1">
								{#if !item && typeof page.value.path === 'string'}
									<Button
										size="sm"
										variant="secondary"
										onclick={() => change(() => setHome(doc, page.rkey))}
									>
										Make home page
									</Button>
								{/if}
								{#if confirmDelete === page.rkey}
									{@const companions = companionsOf(doc, page)}
									{@const links = linksTo(doc, page)}
									{#if links.length}
										<p class={[muted, 'w-full text-xs']} data-atmo-dangling>
											{links.length === 1 ? 'A link' : `${links.length} links`} to it will lead nowhere:
											{links
												.map((link) => `${link.title ?? 'a link'} on ${titleOf(doc, link.page)}`)
												.join(', ')}.
										</p>
									{/if}
									<Button
										size="sm"
										variant="secondary"
										class="text-accent-700 dark:text-accent-300"
										onclick={() => {
											change(() => deletePage(doc, page.rkey));
											expanded = null;
											confirmDelete = null;
											if (!doc.pages.some((entry) => entry.rkey === current)) {
												onopen(doc.pages[0].rkey);
											}
										}}
									>
										Delete{companions.length ? ' with its post page' : ''}
									</Button>
									<Button size="sm" variant="ghost" onclick={() => (confirmDelete = null)}>
										Keep
									</Button>
								{:else}
									<Button size="sm" variant="ghost" onclick={() => (confirmDelete = page.rkey)}>
										Delete
									</Button>
								{/if}
							</div>
						{/if}
					</div>
				{/if}
			</li>
		{/each}
	</ul>

	<div class="px-2 pt-1 pb-4">
		{#if adding}
			<form class="flex flex-col gap-3 px-2.5 pt-2" onsubmit={add} aria-label="New page">
				<div class="flex flex-col gap-1.5">
					<Label for="new-title">Title</Label>
					<Input
						id="new-title"
						bind:value={newTitle}
						maxlength={128}
						autofocus
						oninput={() => {
							if (!pathTouched) newPath = slugify(newTitle);
						}}
					/>
				</div>
				<div class="flex flex-col gap-1.5">
					<Label for="new-path">Address</Label>
					<Input
						id="new-path"
						class="font-mono"
						bind:value={newPath}
						placeholder="/about"
						spellcheck={false}
						autocapitalize="off"
						aria-invalid={!!newCheck.error}
						oninput={() => (pathTouched = true)}
					/>
					{#if newCheck.error}
						<p class="text-accent-700 dark:text-accent-300 text-xs">{newCheck.error}</p>
					{/if}
				</div>
				<SettingsSegmented
					label="Kind of page"
					bind:value={newKind}
					options={PAGE_KINDS.map((kind) => ({ value: kind.id, label: kind.label }))}
				/>
				<div class="flex gap-2">
					<Button
						type="submit"
						size="sm"
						disabled={!newTitle.trim() || !!newCheck.error || !cleanPath(newPath || '/').slice(1)}
					>
						Add page
					</Button>
					<Button size="sm" variant="ghost" onclick={() => (adding = false)}>Cancel</Button>
				</div>
			</form>
		{:else}
			<button
				type="button"
				class={[row, muted, 'hover:text-base-900 dark:hover:text-base-50']}
				onclick={startAdding}
			>
				<Icon img={Plus} size={16} />
				New page
			</button>
		{/if}
	</div>

	<div class="border-base-200 dark:border-base-800 mx-3 border-t"></div>

	<div class="px-3 pt-3 pb-1">
		<h2 class={heading}>Menu</h2>
	</div>
	{#if menu.length === 0}
		<p class={[muted, 'px-5 pb-2 text-sm']}>No menu. Add a page to it, or a link.</p>
	{/if}
	<ol class="flex flex-col gap-1 px-2" data-atmo-menu>
		{#each menu as entry, index (entry.uri + index)}
			<li class="flex items-center gap-1 px-1">
				<div class="flex shrink-0 flex-col">
					<button
						type="button"
						aria-label="Move {entry.label} up"
						disabled={index === 0}
						class="text-base-500 hover:text-base-900 dark:hover:text-base-50 disabled:opacity-25"
						onclick={() => change(() => moveNavigation(doc, index, index - 1))}
					>
						<Icon img={ArrowUp} size={14} />
					</button>
					<button
						type="button"
						aria-label="Move {entry.label} down"
						disabled={index === menu.length - 1}
						class="text-base-500 hover:text-base-900 dark:hover:text-base-50 disabled:opacity-25"
						onclick={() => change(() => moveNavigation(doc, index, index + 1))}
					>
						<Icon img={ArrowDown} size={14} />
					</button>
				</div>
				<div class="min-w-0 flex-1">
					<Input
						aria-label="Menu label"
						class="min-h-9 py-1.5"
						value={entry.label}
						maxlength={64}
						aria-invalid={!entry.label.trim()}
						oninput={(event) =>
							change(() =>
								renameNavigation(doc, index, (event.currentTarget as HTMLInputElement).value)
							)}
					/>
				</div>
				<span class={[muted, 'flex w-24 shrink-0 items-center gap-1 truncate font-mono text-xs']}>
					{#if !entry.uri.startsWith('at://')}<Icon img={ExternalLink} size={12} />{/if}
					<span class="truncate">{target(entry.uri)}</span>
				</span>
				<IconButton
					label="Remove {entry.label} from the menu"
					size="sm"
					variant="ghost"
					onclick={() => change(() => removeNavigation(doc, index))}
				>
					<Icon img={X} size={14} />
				</IconButton>
			</li>
		{/each}
	</ol>
	<div class="px-2 pt-1 pb-6">
		{#if linking}
			<form class="flex flex-col gap-3 px-2.5 pt-2" onsubmit={addLink} aria-label="New link">
				<div class="flex flex-col gap-1.5">
					<Label for="link-url">Link</Label>
					<Input
						id="link-url"
						bind:value={linkUrl}
						placeholder="https://"
						autofocus
						spellcheck={false}
						autocapitalize="off"
						aria-invalid={!!linkError}
					/>
					{#if linkError}
						<p class="text-accent-700 dark:text-accent-300 text-xs">{linkError}</p>
					{/if}
				</div>
				<div class="flex flex-col gap-1.5">
					<Label for="link-label">Label</Label>
					<Input id="link-label" bind:value={linkLabel} maxlength={64} />
				</div>
				<div class="flex gap-2">
					<Button type="submit" size="sm" disabled={!linkUrl.trim()}>Add link</Button>
					<Button size="sm" variant="ghost" onclick={() => (linking = false)}>Cancel</Button>
				</div>
			</form>
		{:else}
			<button
				type="button"
				class={[row, muted, 'hover:text-base-900 dark:hover:text-base-50']}
				onclick={() => {
					linking = true;
					linkError = undefined;
				}}
			>
				<Icon img={Plus} size={16} />
				Link
			</button>
		{/if}
	</div>
</aside>
