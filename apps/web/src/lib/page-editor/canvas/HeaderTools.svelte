<script lang="ts">
	import { Button, Checkbox, Icon, IconButton, Input, Label } from '@atmo-dev/kit';
	import { ArrowDown, ArrowUp, Link, PanelTop, Plus, X } from '@sketchyicons/svelte';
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
	import { addMenuPage, setHeader } from '../header.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import Sheet from '../ui/Sheet.svelte';

	let { ed }: { ed: EditorState } = $props();
	const choices = [
		['bar', 'Horizontal'],
		['center', 'Centered'],
		['rail', 'Sidebar'],
		['floating', 'Floating'],
		['none', 'No header'],
		[undefined, 'Classic']
	] as const;
	let open = $state(false);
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
	function choose(layout?: HeaderLayout) {
		setHeader(ed, layout ? { layout, fade: look?.fade } : undefined);
	}
	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (adding === 'page') {
			if (!addMenuPage(ed, title)) return;
			open = false;
		} else {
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
					const issue = addExternal(draft, title, uri);
					if (issue) throw new Error(issue);
				})
			)
				return;
		}
		form();
	}
</script>

<div class="mx-auto flex max-w-lg px-4 pt-3 @5xl/wrapper:max-w-4xl @5xl/wrapper:px-8">
	<Sheet
		title="Header and menu"
		bind:open={
			() => open,
			(next) => {
				open = next;
				if (!next) form();
			}
		}
		align="start"
		class="w-[22rem]"
	>
		{#snippet button({ props })}
			<button
				{...props}
				type="button"
				class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[.8125rem] font-medium hover:bg-current/5 focus-visible:outline-2"
				aria-label="Header and menu"
			>
				<Icon img={PanelTop} size={16} />Header
			</button>
		{/snippet}
		<div class="grid gap-2 text-sm">
			<h3 class="font-semibold">This page</h3>
			<div class="grid grid-cols-3 gap-2">
				{#each choices as [layout, label] (label)}
					{@const x = layout === 'rail' ? 31 : 5}
					{@const y = layout === 'bar' ? 21 : layout === 'center' ? 33 : !layout ? 36 : 4}
					<button
						type="button"
						aria-pressed={look?.layout === layout}
						class="border-base-200 dark:border-base-600 aria-pressed:border-accent-500 aria-pressed:bg-accent-500/10 hover:bg-base-500/5 grid cursor-pointer justify-items-center gap-1 rounded-xl border p-1.5 text-xs"
						onclick={() => choose(layout)}
					>
						<svg class="w-full max-w-20" viewBox="0 0 84 48" aria-hidden="true" fill="currentColor">
							{#if layout === 'bar'}
								<circle cx="10" cy="10" r="5" /><rect
									x="18"
									y="8"
									width="17"
									height="4"
									rx="2"
								/><path d="M49 10h8m3 0h8m3 0h8" stroke="currentColor" stroke-width="2" />
							{:else if layout === 'center'}
								<circle cx="42" cy="9" r="7" /><rect
									x="30"
									y="19"
									width="24"
									height="3"
									rx="1"
								/><path d="M26 27h8m3 0h9m3 0h9" stroke="currentColor" stroke-width="2" />
							{:else if layout === 'rail'}
								<circle cx="13" cy="11" r="7" /><path
									d="M6 24h18M6 31h12M6 38h15"
									stroke="currentColor"
									stroke-width="2"
								/>
							{:else if layout === 'floating'}
								<rect x="22" y="9" width="40" height="11" rx="6" /><path
									d="M28 14h7m3 0h7m3 0h7"
									stroke="white"
									stroke-width="2"
								/>
							{:else if !layout}
								<circle cx="14" cy="12" r="8" /><rect
									x="6"
									y="23"
									width="24"
									height="4"
									rx="1"
								/><rect x="6" y="30" width="60" height="2" rx="1" />
							{/if}
							<rect {x} {y} width={79 - x} height={45 - y} opacity=".14" rx="3" />
						</svg>{label}
					</button>
				{/each}
			</div>
			{#if look}
				<Label>
					<Checkbox
						checked={!!look.fade}
						onchange={(e) => look && setHeader(ed, { ...look, fade: e.currentTarget.checked })}
					/>Fade in on arrival
				</Label>
				{#if ed.pages.length > 1}
					<Button
						size="sm"
						variant="secondary"
						onclick={() => {
							setHeader(ed, look, true);
							open = false;
						}}
					>
						Apply header to all pages
					</Button>
				{/if}
			{/if}
			<h3 class="border-base-200 dark:border-base-700 border-t pt-3 font-semibold">Site menu</h3>
			{#if look?.layout === 'none'}<p class="text-xs">The menu won’t appear on this page.</p>{/if}
			{#if ed.menu.length && editing === undefined}
				<div class="grid gap-1">
					{#each ed.menu as item, i (i)}
						{@const target = navPage(ed.doc, item)}
						<div class="flex min-w-0 items-center gap-0.5">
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
								label={`Move ${item.label} up`}
								disabled={i === 0}
								onclick={() => ed.edit((draft) => moveNavigation(draft, i, i - 1))}
							>
								<Icon img={ArrowUp} size={15} />
							</IconButton>
							<IconButton
								size="sm"
								label={`Move ${item.label} down`}
								disabled={i === ed.menu.length - 1}
								onclick={() => ed.edit((draft) => moveNavigation(draft, i, i + 1))}
							>
								<Icon img={ArrowDown} size={15} />
							</IconButton>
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
				{#if adding}
					<form class="grid gap-2" onsubmit={submit}>
						<Input
							bind:value={title}
							aria-label={adding === 'page' ? 'New page name' : 'Link label'}
							placeholder={adding === 'page' ? 'Page name' : 'Link label'}
							maxlength={64}
						/>
						{#if adding === 'link'}<Input
								bind:value={address}
								aria-label="Web address"
								placeholder="https://example.com"
							/>{/if}
						{#if error}<p role="alert" class="text-xs">{error}</p>{/if}
						<div class="flex justify-end gap-2">
							<Button size="sm" variant="ghost" onclick={() => form()}>Cancel</Button><Button
								size="sm"
								type="submit"
							>
								{adding === 'page'
									? 'Create page'
									: editing !== undefined
										? 'Save link'
										: 'Add to menu'}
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
</div>
