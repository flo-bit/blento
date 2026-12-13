<script lang="ts">
	// Pages and sections stay in the same place in both editor modes.
	import {
		Button,
		Checkbox,
		Icon,
		IconButton,
		Input,
		Label,
		Tabs,
		ToggleGroup,
		ToggleGroupItem
	} from '@atmo-dev/kit';
	import { ChevronDown, GripVertical, House, Trash2, Plus, FileText } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { navPage, moveNavigation, type StoredPage } from '@atmo-dev/kit/page-editor/core';
	import { readHeader } from '#lib/page/header.ts';
	import { sectionLook } from '../../page/section-look.ts';
	import SectionSample from './SectionSample.svelte';
	import { kindOf, type ProfilePosition } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { dragReorder } from '../canvas/reorder.ts';
	import Settings from './Settings.svelte';
	import CardLayout from './CardLayout.svelte';

	let {
		ed,
		view = $bindable('pages'),
		onguide,
		onadd,
		onaddpage,
		onopen
	}: {
		ed: EditorState;
		view?: string;
		onguide: () => void;
		/** Asks for the chooser, at its sections. */
		onadd: () => void;
		onaddpage?: () => void;
		/** A page or section was chosen to look at. */
		onopen: () => void;
	} = $props();

	const id = $props.id();
	const items = [
		{ value: 'pages', label: 'Pages' },
		{ value: 'sections', label: 'Sections' }
	];
	let openSection = $state<string | null>(null);
	$effect(() => {
		if (ed.currentId !== openSection) openSection = null;
	});
	let openPage = $state<string | null>(null);
	// Decide once: a title can briefly match a custom label as the author types.
	let keepMenuLabel = false;
	const row = 'min-w-0 rounded-xl';
	const rowOpen = 'bg-base-50 dark:bg-base-800/50';
	const rowHeader = 'flex items-center rounded-xl p-1 transition-colors';
	const rowHover = 'hover:bg-base-100 dark:hover:bg-base-800';
	const chevron = 'shrink-0 motion-safe:transition-transform motion-safe:duration-150';
	const grip =
		'grid size-8 shrink-0 cursor-grab touch-none place-items-center text-base-500 hover:text-base-900 dark:hover:text-base-200';
	const rowButton =
		'flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-[.8125rem] outline-accent-700 focus-visible:outline-2 dark:outline-accent-300';
	const field = 'grid gap-1.5';
	const reorder = (event: KeyboardEvent, move: (by: number) => void) => {
		const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!by || !event.altKey) return;
		event.preventDefault();
		move(by);
	};
	const moveSectionTo = (section: PageNode, to: number) => {
		const from = ed.content.indexOf(section);
		if (from >= 0 && to !== from) ed.moveSection(section, to - from);
	};
	const movePage = (page: StoredPage, by: number) => {
		// Pages are kept in the menu's order; the menu is what visitors see.
		const menu = ed.menu;
		const at = menu.findIndex((item) => navPage(ed.doc, item)?.rkey === page.rkey);
		const to = at + by;
		if (at < 0 || to < 0 || to >= menu.length) return;
		ed.edit((draft) => moveNavigation(draft, at, to));
	};
</script>

<Tabs
	{items}
	bind:value={view}
	label="Structure"
	class="flex-1 pb-5 [&_[role=tab]]:flex-1 [&_[role=tab]]:px-3 [&>[role=tablist]]:w-full [&>[role=tablist]]:justify-between [&>[role=tabpanel]]:pt-3"
>
	{#snippet children(value)}
		{#if value === 'sections'}
			<div class="grid grid-cols-1 gap-0.5">
				{#if !ed.several}
					<p class="text-base-600 dark:text-base-400 px-1 pb-2 text-xs leading-relaxed">
						Switch to Advanced to add more sections.
					</p>
				{/if}
				{#each ed.content as section, index (section.id)}
					{@const open = openSection === section.id}
					{#if !ed.several}
						<div class="grid gap-3 px-1 pt-1">
							<h3 class="text-sm font-medium">
								{['links', 'grid'].includes(kindOf(section))
									? 'Card layout'
									: ed.sectionName(section)}
							</h3>
							<Settings {ed} node={section} structure fixed />
						</div>
					{:else}
						<div data-row class={[row, open && rowOpen]}>
							<div
								class={[
									rowHeader,
									ed.section === section
										? 'bg-accent-500/10 text-accent-700 dark:text-accent-300'
										: rowHover
								]}
							>
								{#if ed.content.length > 1}
									<span
										aria-hidden="true"
										class={grip}
										onpointerdown={(event) =>
											dragReorder(event, index, (_from, to) => moveSectionTo(section, to))}
									>
										<Icon img={GripVertical} size={15} />
									</span>
								{/if}
								<button
									type="button"
									aria-expanded={open}
									aria-current={ed.section === section ? 'true' : undefined}
									class={rowButton}
									onclick={() => {
										openSection = open ? null : section.id;
										ed.select(null);
										ed.currentId = section.id;
										document
											.querySelector(`[data-section="${CSS.escape(section.id)}"]`)
											?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
									}}
									onkeydown={(event) => reorder(event, (by) => ed.moveSection(section, by))}
								>
									<span class="bg-base-100 dark:bg-base-950 w-12 shrink-0 rounded-md">
										<SectionSample kind={kindOf(section)} />
									</span>
									<span class="min-w-0 flex-1 truncate font-medium">
										{ed.sectionName(section)}{#if sectionLook(section).hidden}<span
												class="block text-xs font-normal opacity-70"
											>
												Hidden
											</span>{/if}
									</span>
									<Icon
										img={ChevronDown}
										size={14}
										class={[chevron, 'mx-0.5 opacity-70', open && 'rotate-180']}
									/>
								</button>
							</div>
							{#if open}
								<div class="px-3 pt-2 pb-3">
									<Settings {ed} node={section} structure />
								</div>
							{/if}
						</div>
					{/if}
				{:else}
					{#if !ed.several}
						<div class="grid gap-3 px-1 pt-1">
							<h3 class="text-sm font-medium">Card layout</h3>
							<CardLayout {ed} />
						</div>
					{/if}
				{/each}
				{#if ed.several}
					<Button variant="ghost" size="sm" class="mt-1 justify-start" onclick={onadd}>
						<Icon img={Plus} size={16} />Add section
					</Button>
				{/if}
			</div>
		{:else}
			<div class="grid grid-cols-1 gap-0.5">
				{#each ed.pages as item (item.rkey)}
					{@const open = openPage === item.rkey}
					{@const home = item === ed.home}
					<div data-row class={[row, open && rowOpen]}>
						<div
							class={[
								rowHeader,
								item.rkey === ed.open
									? 'bg-accent-500/10 text-accent-700 dark:text-accent-300'
									: rowHover
							]}
						>
							<button
								type="button"
								aria-current={item.rkey === ed.open ? 'page' : undefined}
								class={rowButton}
								onclick={() => {
									ed.openPage(item.rkey);
									onopen();
								}}
								onkeydown={(event) => reorder(event, (by) => movePage(item, by))}
							>
								<Icon img={home ? House : FileText} size={16} class="shrink-0 opacity-80" />
								<span
									class={[
										'min-w-0 truncate',
										item.rkey === ed.open ? 'font-medium' : 'text-base-600 dark:text-base-400'
									]}
								>
									{ed.pageTitle(item)}
								</span>
							</button>
							<IconButton
								size="sm"
								label="{ed.pageTitle(item)} settings"
								class="rounded-lg! text-inherit! hover:bg-current/10! active:bg-current/15!"
								aria-expanded={open}
								onclick={() => (openPage = open ? null : item.rkey)}
							>
								<Icon img={ChevronDown} size={14} class={[chevron, open && 'rotate-180']} />
							</IconButton>
						</div>
						{#if open}
							{@const inMenu = ed.inMenu(item)}
							<div class="grid gap-3.5 px-3 py-3">
								<div class={field}>
									<Label for="{id}-title-{item.rkey}">Title</Label>
									<Input
										id="{id}-title-{item.rkey}"
										placeholder={ed.pageTitle(item)}
										value={typeof item.value.title === 'string' ? item.value.title : ''}
										onfocus={() => {
											keepMenuLabel = ed.menu.some(
												(link) =>
													navPage(ed.doc, link)?.rkey === item.rkey &&
													link.label !== ed.defaultMenuLabel(item)
											);
										}}
										oninput={(event) => ed.rename(item, event.currentTarget.value, keepMenuLabel)}
									/>
								</div>
								<div class={field}>
									<Label for="{id}-path-{item.rkey}">Address</Label>
									<Input
										id="{id}-path-{item.rkey}"
										value={home ? '/' : String(item.value.path ?? '')}
										disabled={home}
										autocomplete="off"
										onchange={(event) => {
											ed.setPath(item, event.currentTarget.value);
											event.currentTarget.value = String(
												ed.doc.pages.find((page) => page.rkey === item.rkey)?.value.path ?? ''
											);
										}}
									/>
								</div>
								{#if !readHeader(item.value.theme)}
									<div class={field}>
										<span class="text-[.8125rem] font-medium">Profile</span>
										<ToggleGroup
											class="w-fit"
											aria-label="Profile"
											bind:value={
												() => ed.profileOf(item),
												(position) =>
													void (position && ed.setProfile(item, position as ProfilePosition))
											}
										>
											<ToggleGroupItem value="top">Top</ToggleGroupItem>
											<ToggleGroupItem value="side">Side</ToggleGroupItem>
											<ToggleGroupItem value="none">Off</ToggleGroupItem>
										</ToggleGroup>
									</div>
								{/if}
								<!-- A single page only needs this if the menu also has an external link. -->
								{#if ed.pages.length > 1 || ed.menu.length > (inMenu ? 1 : 0)}
									<Label>
										<Checkbox
											checked={inMenu}
											onchange={(event) => ed.setInMenu(item, event.currentTarget.checked)}
										/>In the menu
									</Label>
								{/if}
								{#if !home}
									<div class="-mx-1 -mb-1 flex items-center">
										<Button variant="ghost" size="sm" onclick={() => ed.setHome(item)}>
											<Icon img={House} size={15} />Make home
										</Button>
										<IconButton
											size="sm"
											label="Delete page"
											class="red ml-auto"
											onclick={() => ed.removePage(item)}
										>
											<Icon img={Trash2} size={16} />
										</IconButton>
									</div>
								{/if}
							</div>
						{/if}
					</div>
				{/each}
				{#if onaddpage}
					<Button variant="ghost" size="sm" class="mt-1 justify-start" onclick={onaddpage}>
						<Icon img={Plus} size={16} />Add page
					</Button>
				{/if}
			</div>
		{/if}
	{/snippet}
</Tabs>
<div class="border-base-300/70 dark:border-base-700 grid gap-2 border-t px-1 pt-4">
	<h3 class="text-sm font-medium">Editor mode</h3>
	<ToggleGroup
		aria-label="Editor mode"
		class="w-full"
		bind:value={
			() => (ed.several ? 'advanced' : 'simple'),
			(value) => {
				if (value) ed.setSeveral(value === 'advanced');
			}
		}
	>
		<ToggleGroupItem
			class="flex-1 py-2 data-[state=on]:font-semibold data-[state=on]:shadow-sm"
			value="simple"
			disabled={ed.content.length > 1}
		>
			Simple
		</ToggleGroupItem>
		<ToggleGroupItem
			class="flex-1 py-2 data-[state=on]:font-semibold data-[state=on]:shadow-sm"
			value="advanced"
		>
			Advanced
		</ToggleGroupItem>
	</ToggleGroup>
	{#if ed.several || view !== 'sections'}
		<p class="text-base-600 dark:text-base-400 text-xs leading-relaxed">
			{ed.content.length > 1
				? 'Keep Advanced while this page has multiple sections.'
				: ed.several
					? 'Mix several sections on a page.'
					: 'One section per page.'}
		</p>
	{/if}
	<button
		type="button"
		class="text-base-600 hover:text-base-950 dark:text-base-400 dark:hover:text-base-50 mt-2 w-fit cursor-pointer text-xs font-medium underline-offset-4 hover:underline"
		onclick={onguide}
	>
		Quick guide
	</button>
</div>
