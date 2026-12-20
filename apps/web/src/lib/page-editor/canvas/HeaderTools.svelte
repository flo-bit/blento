<script lang="ts">
	import {
		Button,
		Checkbox,
		Icon,
		IconButton,
		Input,
		Label,
		ToggleGroup,
		ToggleGroupItem
	} from '@atmo-dev/kit';
	import { CircleUser, Link, PanelTop, Pencil, Plus, X } from '@sketchyicons/svelte';
	import {
		addExternal,
		externalLink,
		moveNavigation,
		navPage,
		removeNavigation,
		renameNavigation,
		setDraftNavigation,
		NAV_MAX
	} from '@atmo-dev/kit/page-editor/core';
	import { readHeader, type HeaderLayout } from '#lib/page/header.ts';
	import { customHeader, restoreHeader, setHeader, startMenu } from '../header.ts';
	import NewPage from '../ui/NewPage.svelte';
	import OrderHandle from '../ui/OrderHandle.svelte';
	import ProfileLayout from '../ui/ProfileLayout.svelte';
	import ProfileFields, { type ProfileDetails } from '../ui/ProfileFields.svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import Sheet from '../ui/Sheet.svelte';

	let {
		ed,
		profile,
		structure = false
	}: { ed: EditorState; profile?: ProfileDetails; structure?: boolean } = $props();
	const label = $derived(profile ? 'Edit profile' : 'Edit header');
	const choices = [
		['bar', 'Horizontal'],
		['center', 'Centered'],
		['rail', 'Sidebar'],
		['floating', 'Floating'],
		['none', 'No header'],
		['classic', 'Classic']
	] as const;
	let open = $state(false);
	let local = $derived(customHeader(ed.page));
	const look = $derived(readHeader(ed.page.value.theme));
	const hidden = $derived(ed.pages.filter((page) => !ed.inMenu(page)));
	let adding = $state<'page' | 'link'>();
	let editing = $state<number>();
	let title = $state('');
	let address = $state('');
	let error = $state('');
	function form(mode?: 'page' | 'link', index?: number) {
		adding = mode;
		editing = index;
		const entry = index === undefined ? undefined : ed.menu[index];
		title = entry?.label ?? '';
		address = entry?.uri ?? '';
		error = '';
	}
	function choose(layout: HeaderLayout, fade = look?.fade) {
		setHeader(ed, { layout, fade }, !local);
	}
	function submit(event: SubmitEvent) {
		event.preventDefault();
		const { uri, error: issue } = externalLink(address);
		if (!uri) {
			error = issue ?? 'Check the address.';
			return;
		}
		if (
			!ed.edit((draft) => {
				if (editing !== undefined) {
					const items = ed.menu;
					const current = items[editing];
					if (!current || navPage(ed.doc, current)) throw new Error('This link changed.');
					items[editing] = { ...current, uri, label: title.trim() || current.label };
					setDraftNavigation(draft, items);
					return;
				}
				startMenu(ed, draft);
				const issue = addExternal(draft, title, uri);
				if (issue) throw new Error(issue);
			})
		)
			return;
		form();
	}
</script>

{#if profile}
	<Sheet title="Edit profile" align="start" class="w-[22rem]" button={trigger}>
		<div class="grid gap-2 text-sm">
			<ProfileFields {ed} {profile} description />
			<h3 class="mt-2 font-semibold">Profile on this page</h3>
			<ProfileLayout {ed} page={ed.page} />
		</div>
	</Sheet>
{:else}
	{@render menu()}
{/if}

{#snippet trigger({ props }: { props: Record<string, unknown> })}
	<button
		{...props}
		type="button"
		aria-label={label}
		data-menu-action={!structure && !profile ? '' : undefined}
		class={structure
			? 'hover:bg-base-100 dark:hover:bg-base-800 flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-[.8125rem] font-medium focus-visible:outline-2'
			: 'context-action inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-zinc-950/85 px-3 font-sans text-xs font-medium whitespace-nowrap text-white shadow-sm ring-1 ring-white/30 hover:bg-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2'}
	>
		{#if structure}
			<Icon img={profile ? CircleUser : PanelTop} size={16} />{profile ? 'Profile' : 'Header'}
			<Icon img={Pencil} size={14} class="ml-auto opacity-70" />
		{:else}
			<Icon img={Pencil} size={14} />{label}
		{/if}
	</button>
{/snippet}

{#snippet menu()}
	<Sheet
		title="Header and menu"
		bind:open={
			() => open,
			(next) => {
				open = next;
				if (!next) {
					form();
					local = customHeader(ed.page);
				}
			}
		}
		align="start"
		class="w-[22rem]"
	>
		{#snippet button(args)}{@render trigger(args)}{/snippet}
		<div class="grid gap-2 text-sm">
			<ToggleGroup
				aria-label="Header scope"
				class="w-full"
				bind:value={
					() => (local ? 'page' : 'all'),
					(value) => {
						if (value) local = value === 'page';
					}
				}
			>
				<ToggleGroupItem class="flex-1" value="all">
					{ed.pages.some(customHeader) ? 'Site default' : 'All pages'}
				</ToggleGroupItem>
				<ToggleGroupItem class="flex-1" value="page">This page</ToggleGroupItem>
			</ToggleGroup>
			{#if customHeader(ed.page)}
				<Button
					size="sm"
					variant="ghost"
					onclick={() => {
						restoreHeader(ed);
						local = false;
					}}
				>
					Use site default
				</Button>
			{/if}
			<div class="grid grid-cols-3 gap-2">
				{#each choices as [layout, label] (label)}
					{@const x = layout === 'rail' ? 31 : 5}
					{@const y = layout === 'none' || layout === 'rail' || layout === 'floating' ? 4 : 18}
					<button
						type="button"
						aria-pressed={(look?.layout ?? 'classic') === layout}
						class="border-base-200 dark:border-base-600 aria-pressed:border-accent-500 aria-pressed:bg-accent-500/10 hover:bg-base-500/5 grid cursor-pointer justify-items-center gap-1 rounded-xl border p-1.5 text-xs"
						onclick={() => choose(layout)}
					>
						<svg class="w-full max-w-20" viewBox="0 0 84 48" aria-hidden="true" fill="currentColor">
							{#if layout === 'bar'}
								<path d="M49 10h8m3 0h8m3 0h8" stroke="currentColor" stroke-width="2" />
							{:else if layout === 'center'}
								<path d="M26 10h8m3 0h9m3 0h9" stroke="currentColor" stroke-width="2" />
							{:else if layout === 'rail'}
								<path d="M6 10h18M6 17h12M6 24h15" stroke="currentColor" stroke-width="2" />
							{:else if layout === 'floating'}
								<rect x="22" y="9" width="40" height="11" rx="6" /><path
									d="M28 14h7m3 0h7m3 0h7"
									stroke="white"
									stroke-width="2"
								/>
							{:else if layout === 'classic'}
								<path d="M5 10h8m3 0h9m3 0h9" stroke="currentColor" stroke-width="2" />
							{/if}
							<rect {x} {y} width={79 - x} height={45 - y} opacity=".14" rx="3" />
						</svg>{label}
					</button>
				{/each}
			</div>
			<Label>
				<Checkbox
					checked={!!look?.fade}
					onchange={(e) => choose(look?.layout ?? 'classic', e.currentTarget.checked)}
				/>Fade in on arrival
			</Label>
			<h3 class="border-base-200 dark:border-base-700 border-t pt-3 font-semibold">Site menu</h3>
			{#if look?.layout === 'none'}
				<p class="text-xs">The header is hidden. Menu links are shared across pages.</p>
			{:else if !ed.menu.length && !adding}
				<p class="text-xs">Add a page or link to show the header.</p>
			{:else if local}
				<p class="text-xs">Menu links are shared across pages.</p>
			{/if}
			{#if ed.menu.length && editing === undefined}
				<div class="grid gap-1">
					{#each ed.menu as item, i (i)}
						{@const target = navPage(ed.doc, item)}
						<div data-order-row class="flex min-w-0 items-center gap-0.5">
							{#if ed.menu.length > 1}
								<OrderHandle
									label={item.label}
									index={i}
									count={ed.menu.length}
									onmove={(from, to) => ed.edit((draft) => moveNavigation(draft, from, to))}
								/>
							{/if}
							<input
								class="bg-base-100/70 hover:bg-base-100 focus-visible:outline-accent-700 dark:bg-base-800/70 dark:hover:bg-base-800 dark:focus-visible:outline-accent-300 min-w-0 flex-1 truncate rounded-lg border-none p-2 text-sm focus-visible:outline-2"
								aria-label={`Menu label ${i + 1}`}
								title={target ? ed.pageTitle(target) : item.uri}
								maxlength="64"
								value={item.label}
								onchange={(e) => {
									const name = e.currentTarget.value.trim();
									if (!name) e.currentTarget.value = item.label;
									else if (name !== item.label)
										ed.edit((draft) => renameNavigation(draft, i, name));
								}}
								onkeydown={(e) => {
									if (e.isComposing) return;
									if (e.key === 'Escape') {
										e.currentTarget.value = item.label;
										e.stopPropagation();
									}
									if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
								}}
							/>
							{#if !target}<IconButton
									size="sm"
									label={`Edit ${item.label} link`}
									onclick={() => form('link', i)}
								>
									<Icon img={Link} size={14} />
								</IconButton>{/if}
							<IconButton
								size="sm"
								label={`Remove ${item.label} from menu`}
								onclick={() => ed.edit((draft) => removeNavigation(draft, i))}
							>
								<Icon img={X} size={15} />
							</IconButton>
						</div>
					{/each}
				</div>
			{/if}
			{#if ed.menu.length < NAV_MAX || editing !== undefined}
				{#if hidden.length && (ed.pages.length > 1 || ed.menu.length) && editing === undefined}
					<div class="flex flex-wrap gap-1">
						{#each hidden as page (page.rkey)}
							<Button
								size="sm"
								variant="secondary"
								class="max-w-full"
								aria-label={`Show ${ed.pageTitle(page)} in menu`}
								onclick={() => ed.setInMenu(page, true)}
							>
								<Icon img={Plus} size={14} /><span class="truncate">{ed.pageTitle(page)}</span>
							</Button>
						{/each}
					</div>
				{/if}
				{#if adding === 'page'}
					<NewPage
						{ed}
						oncancel={() => form()}
						ondone={() => {
							open = false;
							form();
						}}
					/>
				{:else if adding === 'link'}
					<form class="grid gap-2" onsubmit={submit}>
						<Input
							bind:value={title}
							aria-label="Link label"
							placeholder="Link label"
							maxlength={64}
						/>
						<Input
							bind:value={address}
							aria-label="Web address"
							placeholder="https://example.com"
						/>
						{#if error}<p role="alert" class="text-xs">{error}</p>{/if}
						<div class="flex justify-end gap-2">
							<Button size="sm" variant="ghost" onclick={() => form()}>Cancel</Button><Button
								size="sm"
								type="submit"
							>
								{editing !== undefined ? 'Save link' : 'Add to menu'}
							</Button>
						</div>
					</form>
				{:else}
					<div class="flex gap-1">
						<Button size="sm" variant="ghost" onclick={() => form('page')}>
							<Icon img={Plus} size={15} />Add page
						</Button><Button size="sm" variant="ghost" onclick={() => form('link')}>
							<Icon img={Link} size={15} />Add link
						</Button>
					</div>
				{/if}
			{:else}<p class="text-xs">Menu full ({NAV_MAX} items).</p>{/if}
		</div>
	</Sheet>
{/snippet}

<style>
	@media (hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) {
		:global([data-edit-region]:not(:hover))
			[data-menu-action]:not(:focus-visible, [aria-expanded='true']) {
			opacity: 0;
			pointer-events: none;
		}
	}
</style>
