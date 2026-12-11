<script lang="ts">
	// Structure only: this page's sections, the site's pages with their settings, and what applies
	// to the whole site (its look). Card settings stay next to the card, never here.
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
	import { ChevronDown, GripVertical, House, Trash2, Plus } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { StoredPage } from '@atmo-dev/kit/page-editor/core';
	import { sections } from '../../page/sections.ts';
	import { kindOf, type ProfilePosition } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { dragReorder } from '../canvas/reorder.ts';
	import Look from './Look.svelte';
	import Settings from './Settings.svelte';

	let {
		ed,
		view = $bindable('pages'),
		onaddress,
		avatar,
		name,
		onadd,
		onopen
	}: {
		ed: EditorState;
		view?: string;
		onaddress?: () => void;
		avatar?: string;
		name?: string;
		/** Asks for the chooser, at its sections. */
		onadd: () => void;
		/** A page or section was chosen to look at. */
		onopen: () => void;
	} = $props();

	const id = $props.id();
	const pages = { value: 'pages', label: 'Pages' },
		site = { value: 'site', label: 'Site' },
		layouts = { value: 'sections', label: 'Sections' };
	let items = $derived(ed.several ? [layouts, pages, site] : [pages, site, layouts]);
	let openSection = $state<string | null>(null);
	let openPage = $state<string | null>(null);
	const row = 'min-w-0 rounded-ui';
	const rowOpen = 'bg-base-50 dark:bg-base-900';
	const grip =
		'grid h-9 w-6 shrink-0 cursor-grab touch-none place-items-center text-base-400 dark:text-base-600';
	const rowButton =
		'flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-ui pr-2 text-left text-[.8125rem] outline-accent-700 focus-visible:outline-2 dark:outline-accent-300';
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
		const at = menu.findIndex((item) => item.uri.endsWith(`/${page.rkey}`));
		const to = at + by;
		if (at < 0 || to < 0 || to >= menu.length) return;
		ed.edit((draft) => {
			const list = [...menu];
			const [entry] = list.splice(at, 1);
			list.splice(to, 0, entry);
			draft.site.value.navigation = list;
		});
	};
</script>

<Tabs
	{items}
	bind:value={view}
	label="Structure"
	class="[&_[role=tab]]:px-3 [&>[role=tablist]]:w-full [&>[role=tablist]]:justify-between [&>[role=tabpanel]]:pt-3"
>
	{#snippet children(value)}
		{#if value === 'sections'}
			<div class="grid grid-cols-1 gap-0.5">
				{#each ed.content as section, index (section.id)}
					{@const open = openSection === section.id}
					{#if !ed.several}
						<div class="grid gap-3 px-1 pt-1">
							<h3 class="text-sm font-medium">
								{['links', 'grid'].includes(kindOf(section))
									? 'Card layout'
									: ed.sectionName(section)}
							</h3>
							<Settings {ed} node={section} fixed />
						</div>
					{:else}
						<div data-row class={[row, open && rowOpen]}>
							<div class="flex items-center">
								<span
									aria-hidden="true"
									class={grip}
									onpointerdown={(event) =>
										dragReorder(event, index, (_from, to) => moveSectionTo(section, to))}
								>
									<Icon img={GripVertical} size={15} />
								</span>
								<button
									type="button"
									aria-expanded={open}
									aria-current={ed.section === section ? 'true' : undefined}
									class={rowButton}
									onclick={() => {
										openSection = open ? null : section.id;
										ed.currentId = section.id;
										document
											.querySelector(`[data-section="${section.id}"]`)
											?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
									}}
									onkeydown={(event) => reorder(event, (by) => ed.moveSection(section, by))}
								>
									<Icon
										img={sections[kindOf(section)].icon}
										size={16}
										class="shrink-0 opacity-70"
									/>
									<span class="min-w-0 flex-1 truncate font-medium">{ed.sectionName(section)}</span>
									<Icon img={ChevronDown} size={14} class={['opacity-50', open && 'rotate-180']} />
								</button>
							</div>
							{#if open}
								<div class="px-2 pt-1 pb-3">
									<Settings {ed} node={section} />
								</div>
							{/if}
						</div>
					{/if}
				{/each}
				{#if ed.several}
					<Button variant="ghost" size="sm" class="mt-1 justify-start" onclick={onadd}>
						<Icon img={Plus} size={16} />Add section
					</Button>
				{/if}
			</div>
		{:else if value === 'pages'}
			<div class="grid grid-cols-1 gap-0.5">
				{#each ed.pages as item (item.rkey)}
					{@const open = openPage === item.rkey}
					{@const home = item === ed.home}
					<div data-row class={[row, open && rowOpen]}>
						<div class="flex items-center">
							<span class={grip} aria-hidden="true"></span>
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
								<span
									class={[
										'min-w-0 truncate',
										item.rkey === ed.open ? 'font-medium' : 'text-base-600 dark:text-base-400'
									]}
								>
									{ed.pageTitle(item)}
								</span>
								{#if home}
									<Icon img={House} size={14} label="Home" class="shrink-0 opacity-60" />
								{/if}
							</button>
							<IconButton
								size="sm"
								label="{ed.pageTitle(item)} settings"
								aria-expanded={open}
								onclick={() => (openPage = open ? null : item.rkey)}
							>
								<Icon img={ChevronDown} size={14} class={open ? 'rotate-180' : ''} />
							</IconButton>
						</div>
						{#if open}
							<div class="grid gap-4 px-2 pt-1 pb-3">
								<div class={field}>
									<Label for="{id}-title-{item.rkey}">Title</Label>
									<Input
										id="{id}-title-{item.rkey}"
										value={typeof item.value.title === 'string' ? item.value.title : ''}
										oninput={(event) => ed.rename(item, event.currentTarget.value)}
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
								<Label>
									<Checkbox
										checked={ed.inMenu(item)}
										onchange={(event) => ed.setInMenu(item, event.currentTarget.checked)}
									/>In the menu
								</Label>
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
				<Button
					variant="ghost"
					size="sm"
					class="mt-1 justify-start"
					onclick={() => {
						const rkey = ed.addPage('');
						if (rkey) openPage = rkey;
					}}
				>
					<Icon img={Plus} size={16} />Add page
				</Button>
			</div>
		{:else}
			<div class="grid gap-5 px-1">
				<div class={field}>
					<Label for="{id}-name">Site name</Label>
					<Input
						id="{id}-name"
						value={typeof ed.doc.site.value.name === 'string' ? ed.doc.site.value.name : ''}
						placeholder={name}
						oninput={(event) => ed.setSiteText('name', event.currentTarget.value)}
					/>
				</div>
				{#if onaddress}<Button variant="secondary" size="sm" onclick={onaddress}>
						Page address
					</Button>{/if}
				<Look {ed} {avatar} {name} />
			</div>
		{/if}
	{/snippet}
</Tabs>
<div class="border-base-300/70 dark:border-base-700 mt-5 grid gap-2 border-t px-1 pt-4">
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
		<ToggleGroupItem class="flex-1" value="simple" disabled={ed.content.length > 1}>
			Simple
		</ToggleGroupItem>
		<ToggleGroupItem class="flex-1" value="advanced">Advanced</ToggleGroupItem>
	</ToggleGroup>
	<p class="text-base-600 dark:text-base-400 text-xs leading-relaxed">
		{ed.content.length > 1
			? 'Keep Advanced while this page has multiple sections.'
			: ed.several
				? 'Mix several sections on a page.'
				: 'One section per page. Use Advanced to mix layouts.'}
	</p>
</div>
