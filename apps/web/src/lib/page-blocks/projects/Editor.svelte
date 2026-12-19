<script lang="ts">
	import { Button, Icon, Input, Menu, MenuItem, MenuSeparator, Modal, Select } from '@atmo-dev/kit';
	import { Ellipsis, ImagePlus, PenLine, Plus, Trash2, X } from '@sketchyicons/svelte';
	import { createAttachmentKey } from 'svelte/attachments';
	import { photoDrop } from '#lib/page-editor/canvas/photo-drop.ts';
	import type { FieldDraft } from './field.ts';
	import {
		LIMITS,
		STATUSES,
		layoutOf,
		webUrl,
		type ProjectView,
		type Status
	} from '#lib/page/projects.ts';
	import type { EditorProps } from '../types.ts';
	import Projects from './Projects.svelte';
	import Grip from './Grip.svelte';
	import Field from './Field.svelte';
	import Sheet from '#lib/page-editor/ui/Sheet.svelte';
	import { pastedAddresses } from '#lib/page-editor/project-import.ts';

	let { ed, options }: EditorProps = $props();
	const store = $derived(ed.projects);
	const projects = $derived(store?.views ?? []);
	const layout = $derived(layoutOf(options.layout));

	/** The project the owner is working on: its tools and empty fields show. */
	let selected = $state<string | null>(null);
	let drafts = $state<Record<string, FieldDraft>>({});
	let adding = $state('');
	let addError = $state('');
	let confirm = $state.raw<ProjectView | null>(null);
	let root = $state<HTMLElement>();

	const withScheme = (raw: string) => (/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);

	export function addContent() {
		root?.querySelector<HTMLInputElement>('[name="project-new"]')?.focus();
	}

	// --- In place: name and description -----------------------------------------------------

	/** Stores a field; the reason when it can't (the field keeps the text and shows it). */
	function rename(p: ProjectView, value: string) {
		const text = value.trim();
		if (!store) return 'Projects aren’t available here.';
		if (!text) return 'Give the project a name.';
		if (text === p.name) return;
		const issue = store.issue(p.id, { name: text });
		if (issue) return issue;
		if (!store.update(p.id, { name: text })) return 'This project changed. Press Escape to undo.';
	}
	function describe(p: ProjectView, value: string) {
		const text = value.trim();
		if (!store) return 'Projects aren’t available here.';
		if (text === (p.description ?? '')) return;
		const issue = store.issue(p.id, { description: text || null });
		if (issue) return issue;
		if (!store.update(p.id, { description: text || null }))
			return 'This project changed. Press Escape to undo.';
	}
	/** Projects whose description field is in use: it stays on screen while selection moves. */
	let editing = $state<Record<string, boolean>>({});

	// --- Images: the icon or cover is the button -----------------------------------------------

	let picker = $state<HTMLInputElement>();
	let picking: { id: string; kind: 'icon' | 'cover' } | null = null;
	function chooseImage(p: ProjectView, kind: 'icon' | 'cover') {
		selected = p.id;
		picking = { id: p.id, kind };
		picker?.click();
	}
	function picked(event: Event & { currentTarget: HTMLInputElement }) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = '';
		const target = picking;
		picking = null;
		if (file && target) replaceImage(target, file);
	}
	const dropKey = createAttachmentKey();
	function imageProps(p: ProjectView, kind: 'icon' | 'cover') {
		return {
			[dropKey]: (element: HTMLElement) =>
				photoDrop(element, {
					replace: (file) => replaceImage({ id: p.id, kind }, file)
				}).destroy
		};
	}
	function replaceImage(target: { id: string; kind: 'icon' | 'cover' }, file: File) {
		if (!store) return;
		if (!file.size || !/^image\/(png|jpeg|webp|gif)$/.test(file.type))
			return ed.say('Choose a PNG, JPEG, WebP or GIF.');
		if (file.size > 512 * 1024) return ed.say('Choose an image under 512 KB.');
		const before = store.project(target.id);
		const reader = new FileReader();
		reader.onload = () => {
			if (
				store?.project(target.id) !== before ||
				!store?.update(target.id, { [target.kind]: reader.result })
			)
				ed.say('This project changed. Choose the image again.');
		};
		reader.onerror = () => ed.say('Could not read the image.');
		reader.readAsDataURL(file);
	}

	// --- Details: address, status and links, in a small popover -----------------------------

	let details = $state<{
		id: string;
		anchor: HTMLElement | null;
		url: string;
		status: Status | '';
		links: { uri: string; label: string }[];
		error: string;
	} | null>(null);
	function openDetails(p: ProjectView, anchor: HTMLElement | null) {
		const project = store?.project(p.id);
		if (!project) return;
		selected = p.id;
		details = {
			id: p.id,
			anchor,
			url: project.href ?? '',
			status: project.status ?? '',
			links: project.links.map((l) => ({ uri: l.href, label: l.label })),
			error: ''
		};
	}
	function saveDetails() {
		if (!details || !store) return;
		const address = details.url.trim() ? webUrl(withScheme(details.url.trim())) : null;
		if (details.url.trim() && !address) {
			details.error = 'Enter a web address, like example.com.';
			return;
		}
		const links = details.links
			.filter((l) => l.uri.trim())
			.map((l) => ({ uri: webUrl(withScheme(l.uri.trim())), label: l.label.trim() }));
		if (links.some((l) => !l.uri)) {
			details.error = 'Each link needs a web address.';
			return;
		}
		const fields = {
			href: address ?? null,
			status: details.status || null,
			links: links.map((l) => ({ href: l.uri!, label: l.label || new URL(l.uri!).hostname }))
		};
		const issue = store.issue(details.id, fields);
		if (issue) {
			details.error = issue;
			return;
		}
		if (!store.update(details.id, fields)) {
			details.error = 'This project changed. Open it again.';
			return;
		}
		details = null;
	}

	// --- Adding: a name, or one or more pasted addresses --------------------------------------

	function add(event: SubmitEvent) {
		event.preventDefault();
		if (!store) return;
		const text = adding.trim();
		if (!text) return;
		const addresses = pastedAddresses(text);
		insert(addresses, text);
	}
	function paste(event: ClipboardEvent) {
		const addresses = pastedAddresses(event.clipboardData?.getData('text') ?? '');
		if (!addresses || adding.trim()) return;
		event.preventDefault();
		insert(addresses, addresses.join(' '));
	}
	function insert(addresses: string[] | null, text: string) {
		if (!store) return;
		const result = store.add(
			addresses?.map((href) => ({ name: new URL(href).hostname.replace(/^www\./, ''), href })) ?? [
				{ name: text }
			]
		);
		adding = result.error ? text : '';
		addError = result.error ?? '';
		if (result.id) selected = result.id;
	}

	// --- Selection -----------------------------------------------------------------------------

	function select(event: PointerEvent | FocusEvent) {
		const card = (event.target as Element | null)?.closest<HTMLElement>('[data-project]');
		if (card) selected = card.dataset.project ?? null;
	}
	/** Selection ends when the pointer or the focus goes somewhere else, never on a plain blur. */
	function deselect(event: FocusEvent | PointerEvent) {
		if (details || confirm) return;
		const target = (
			event.type === 'focusout' ? (event as FocusEvent).relatedTarget : event.target
		) as Element | null;
		if (!target || root?.contains(target) || target.closest?.('[role=menu],[role=dialog]')) return;
		selected = null;
	}
	function keydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && selected && !details && !confirm) {
			(document.activeElement as HTMLElement | null)?.blur();
			selected = null;
		}
	}
</script>

<svelte:window onpointerdown={deselect} />

<input
	bind:this={picker}
	type="file"
	hidden
	accept="image/png,image/jpeg,image/webp,image/gif"
	aria-label="Project image"
	onchange={picked}
/>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={root}
	class="grid min-w-0 gap-3"
	data-projects-editor
	onpointerdown={select}
	onfocusin={select}
	onfocusout={deselect}
	onkeydown={keydown}
>
	{#if !store}<p role="alert">Projects are only available in the local guest editor.</p>{:else}
		{#if projects.length}
			<Projects
				{projects}
				{layout}
				{selected}
				keep={Object.keys(editing).filter((id) => editing[id])}
				editing
				{imageProps}
				onimage={(p, kind) => chooseImage(p, kind)}
				ondetails={(p, event) => openDetails(p, event.currentTarget as HTMLElement)}
			>
				{#snippet name(p)}
					<Field
						bind:current={drafts[`name:${p.id}`]}
						value={p.name}
						label="Name of {p.name}"
						placeholder="Name"
						maxlength={200}
						change={(value) => rename(p, value)}
					/>
				{/snippet}
				{#snippet description(p)}
					<Field
						bind:current={drafts[`description:${p.id}`]}
						value={p.description ?? ''}
						label="Description of {p.name}"
						placeholder="Add a description"
						maxlength={600}
						multiline
						change={(value) => describe(p, value)}
						onediting={(on) => (editing[p.id] = on)}
					/>
				{/snippet}
				{#snippet controls(p, i)}
					<div class="tools" data-project-tools>
						{#if projects.length > 1}
							<Grip
								name={p.name}
								index={i}
								count={projects.length}
								onmove={(to) => store?.move(p.id, to)}
							/>
						{/if}
						<button
							type="button"
							class="card-action context-action compact"
							aria-label="Edit project: {p.name}"
							onclick={(event) => openDetails(p, event.currentTarget)}
						>
							<Icon img={PenLine} size={14} /><span class="action-label">Edit project</span>
						</button>
						<Menu label="{p.name} options" align="end">
							{#snippet trigger({ props })}
								<button {...props} type="button" class="more" aria-label="More for {p.name}">
									<Icon img={Ellipsis} size={16} />
								</button>
							{/snippet}
							<MenuItem icon={ImagePlus} onselect={() => chooseImage(p, 'icon')}>
								{p.icon ? 'Replace icon' : 'Add icon'}
							</MenuItem>
							<MenuItem icon={ImagePlus} onselect={() => chooseImage(p, 'cover')}>
								{p.cover ? 'Replace cover' : 'Add cover'}
							</MenuItem>
							{#if p.icon}<MenuItem onselect={() => store?.update(p.id, { icon: null })}>
									Remove icon
								</MenuItem>{/if}
							{#if p.cover}<MenuItem onselect={() => store?.update(p.id, { cover: null })}>
									Remove cover
								</MenuItem>{/if}
							<MenuSeparator />
							<MenuItem icon={Trash2} destructive onselect={() => (confirm = p)}>
								Delete project…
							</MenuItem>
						</Menu>
					</div>
				{/snippet}
			</Projects>
		{/if}

		<form class="add" onsubmit={add} aria-label="New project">
			<Icon img={Plus} size={16} />
			<input
				name="project-new"
				aria-label="New project"
				placeholder={projects.length
					? 'Add a project, or paste links'
					: 'Name your first project, or paste links'}
				autocomplete="off"
				maxlength={4000}
				bind:value={adding}
				onpaste={paste}
				oninput={() => (addError = '')}
			/>
			{#if adding.trim()}<Button type="submit" size="sm">Add</Button>{/if}
		</form>
		{#if addError}<p role="alert" class="text-center text-sm">{addError}</p>{/if}
	{/if}
</div>

{#if details}
	<Sheet
		title="Details"
		anchor={details.anchor}
		onCloseAutoFocus={(e) => e.preventDefault()}
		bind:open={() => !!details, (open) => !open && (details = null)}
	>
		<form
			class="grid w-72 max-w-full gap-3 text-sm"
			aria-label="Project details"
			onsubmit={(e) => {
				e.preventDefault();
				saveDetails();
			}}
		>
			<label class="grid gap-1">
				<span class="text-xs font-medium">Address</span>
				<Input
					aria-label="Address"
					placeholder="example.com"
					bind:value={details.url}
					maxlength={LIMITS.uri}
					autocomplete="off"
				/>
			</label>
			<label class="grid gap-1">
				<span class="text-xs font-medium">Status</span>
				<Select bind:value={details.status} aria-label="Status">
					<option value="">None</option>
					{#each Object.entries(STATUSES) as [value, label] (value)}
						<option {value}>{label}</option>
					{/each}
				</Select>
			</label>
			<div class="grid gap-2">
				<span class="text-xs font-medium">Links</span>
				{#each details.links as link, i (i)}
					<div class="flex items-center gap-1.5">
						<Input
							aria-label="Link label"
							placeholder="Label"
							bind:value={link.label}
							maxlength={50}
							class="w-24 shrink-0"
						/>
						<Input
							aria-label="Link address"
							placeholder="example.com/code"
							bind:value={link.uri}
							maxlength={LIMITS.uri}
						/>
						<button
							type="button"
							class="grid size-8 shrink-0 place-items-center rounded-full hover:bg-current/10"
							aria-label="Remove link"
							onclick={() => details?.links.splice(i, 1)}
						>
							<Icon img={X} size={15} />
						</button>
					</div>
				{/each}
				{#if details.links.length < LIMITS.links}
					<button
						type="button"
						class="justify-self-start text-xs underline"
						onclick={() => details?.links.push({ uri: '', label: '' })}
					>
						Add a link
					</button>
				{/if}
			</div>
			{#if details.error}<p role="alert">{details.error}</p>{/if}
			<div class="flex justify-end gap-1">
				<Button variant="ghost" size="sm" type="button" onclick={() => (details = null)}>
					Cancel
				</Button>
				<Button type="submit" size="sm">Done</Button>
			</div>
		</form>
	</Sheet>
{/if}

<Modal
	bind:open={() => !!confirm, (open) => !open && (confirm = null)}
	title={confirm ? `Delete ${confirm.name}?` : 'Delete project?'}
	description="This removes it from every Projects section in this draft."
>
	<div class="mt-2 flex justify-end gap-2">
		<Button variant="ghost" size="sm" onclick={() => (confirm = null)}>Cancel</Button>
		<Button
			size="sm"
			onclick={() => {
				if (confirm && !store?.remove(confirm))
					ed.say('This project changed. Review it before deleting.');
				confirm = null;
				selected = null;
			}}
		>
			Delete project
		</Button>
	</div>
</Modal>

<style>
	[data-projects-editor] :global(:is(.icon, .cover)[data-press]) {
		position: relative;
	}
	[data-projects-editor] :global(.cover[data-press]:not(.empty):is(:hover, :focus-visible))::after {
		content: 'Edit image';
		pointer-events: none;
		position: absolute;
		top: 50%;
		left: 50%;
		translate: -50% -50%;
		background: white;
		color: #18181b;
		padding: 0.75rem 1.25rem;
		border-radius: 999px;
		font:
			600 1rem system-ui,
			sans-serif;
		white-space: nowrap;
		box-shadow: 0 2px 6px #0003;
	}
	/* Tools sit on the card's corner and appear only on hover, focus or selection. */
	.tools {
		position: absolute;
		top: 0.5rem;
		right: 0.5rem;
		z-index: 2;
		display: flex;
		gap: 0.25rem;
		opacity: 0;
		pointer-events: none;
		transition: opacity 120ms ease-out;
	}
	:global([data-projects] [data-project]:hover) .tools,
	:global([data-projects] [data-project]:focus-within) .tools,
	:global([data-projects] [data-project][data-selected]) .tools {
		opacity: 1;
		pointer-events: auto;
	}
	.tools .context-action {
		height: 1.75rem;
		max-width: none;
	}
	/* Anchor the tools to the copy, not the cover. */
	:global([data-project]:has(> .cover)) .tools {
		grid-row: 2;
	}
	@container (min-width: 44rem) {
		:global([data-layout='showcase'] [data-project]) .tools {
			grid-row: 1;
			grid-column: 2;
		}
		:global([data-layout='showcase'] [data-project]:nth-child(even)) .tools {
			grid-column: 1;
		}
	}
	@media (hover: hover) {
		:global([data-project]:has(:is([data-press], textarea):hover)) .tools:not(:focus-within) {
			opacity: 0;
			pointer-events: none;
		}
	}
	@media (hover: none), (pointer: coarse) {
		.tools {
			opacity: 1;
			pointer-events: auto;
		}
		:global([data-project]:not([data-selected]))
			.tools:not(:focus-within)
			:global(:is([data-project-grip], .more)) {
			display: none;
		}
		.tools .context-action {
			order: 1;
		}
	}
	:global([data-layout='directory']) .tools {
		top: 0.6rem;
		right: 0;
	}
	.more {
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 999px;
		cursor: pointer;
		color: inherit;
		background: var(--theme-card-bg, Canvas);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.18);
	}
	.more:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 1px;
	}
	:global([data-projects-editor] [data-project][data-selected]) {
		outline: 2px solid color-mix(in srgb, currentColor 35%, transparent);
		outline-offset: 2px;
	}
	.add {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 3rem;
		padding: 0 0.5rem 0 0.9rem;
		border-radius: 0.75rem;
		border: 1px dashed color-mix(in srgb, currentColor 30%, transparent);
		font-size: 0.875rem;
	}
	.add:focus-within {
		border-style: solid;
	}
	.add input {
		flex: 1;
		min-width: 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		padding: 0.6rem 0;
		outline: none;
		box-shadow: none;
	}
</style>
