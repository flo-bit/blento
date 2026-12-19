<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Icon, Input, Modal, Select } from '@atmo-dev/kit';
	import OrderHandle from '#lib/page-editor/ui/OrderHandle.svelte';
	import DatePicker from './DatePicker.svelte';
	import { Plus, Trash2, Link, Image as Photo } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import Destination from '#lib/page-editor/ui/Destination.svelte';
	import {
		destinationLabel,
		linkedPage,
		pageChoices,
		readDestination
	} from '#lib/page-editor/destination.ts';
	import Sheet from '#lib/page-editor/ui/Sheet.svelte';
	import { attachPhoto } from './photo.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import type { EditorProps } from '../types.ts';
	import Adjust from '../adjust.svelte';
	import { appearance, blank, buttonNode, groups, href, photoNode, text } from './story.ts';
	import View from './View.svelte';
	import ActionLabel from './ActionLabel.svelte';
	import PhonePosition from './PhonePosition.svelte';
	import { withFrame, type ImageFrame } from '#lib/page/image-frame.ts';
	import { patchBlock } from '#lib/page/blocks.ts';
	import InlineCrop from '#lib/page-editor/canvas/InlineCrop.svelte';
	import RowCard from '#lib/page-editor/canvas/RowCard.svelte';
	import { photoDrop } from '#lib/page-editor/canvas/photo-drop.ts';
	import { splitSide, type SplitSide } from '#lib/page/split.ts';
	let { ed, section, leaves, kind, options, touch, onkey }: EditorProps = $props();
	let cards = $state<Record<string, RowCard>>({});
	function sideNode(side: SplitSide) {
		return section.children?.find((child) => splitSide(child.style) === side);
	}
	export function editText(id: string, event?: KeyboardEvent) {
		return cards[id]?.edit(event);
	}
	// The container can stack even on desktop. Read the actual grid so the
	// toolbar and side labels follow the same breakpoint as the public layout.
	let vertical = $state<boolean>();
	export function stacked() {
		return vertical ?? phone;
	}
	function watchColumns(element: HTMLElement) {
		const split = element.querySelector('.story-feature.split');
		if (!split) return;
		const observer = new ResizeObserver(() => {
			vertical = getComputedStyle(split).gridTemplateColumns.split(' ').length === 1;
		});
		observer.observe(split);
		return { destroy: () => observer.disconnect() };
	}
	const items = $derived((section.children ?? []).flatMap((node) => leaves.get(node.id) ?? []));
	const feature = $derived(kind === 'hero' || kind === 'split');
	const width = $derived(kind === 'timeline' ? 3 : 2);
	const timeline = $derived(kind === 'timeline');
	const label = $derived(timeline ? 'milestone' : 'question');
	const photo = $derived(section.children?.find(photoNode));
	const count = $derived(groups(section.children ?? [], width, buttonNode).length);
	let root: HTMLDivElement;
	let dismissed = $state(false);
	let draftWidth = $state<number>();
	const look = $derived(appearance(options, kind === 'hero'));
	const phone = $derived(ed.arrangement === 'default');
	let draftPosition = $state<number>();
	function changePhone(frame?: ImageFrame, shared?: ImageFrame, key?: string) {
		const prior = look.phoneFrame ? (options.phoneFrame as object) : {};
		const patch = {
			phoneFrame: frame ? { ...prior, x: frame.x, y: frame.y, zoom: frame.zoom } : undefined
		};
		if (shared && photo) {
			// Changing the phone override and the shared crop is one edit.
			ed.replaceBlock({
				...patchBlock(section, patch),
				children: section.children?.map((node) =>
					node.id === photo?.id ? withFrame(node, shared) : node
				)
			});
		} else ed.setBlock(section, patch, key && `crop:${key}`);
	}
	const photoWidth = $derived(
		draftWidth ??
			look.photoWidth ??
			(look.proportion === 'small' ? 38 : look.proportion === 'large' ? 62 : 50)
	);
	function measureSplit() {
		const media = root
			.querySelector('.split > [data-split-side="media"]')!
			.getBoundingClientRect().width;
		const copy = root
			.querySelector('.split > [data-split-side="copy"]')!
			.getBoundingClientRect().width;
		const sign = look.side === 'right' ? -1 : 1;
		return (dx: number) => ((media + dx * sign) * 100) / (media + copy);
	}
	let input = $state<HTMLInputElement>();
	let picker: { page: string; id: string; kind: string };
	let editing = $state<{ index: number; id?: string; page: string; section: string }>();
	let address = $state('');
	let title = $state('');
	let invalid = $state(false);
	const uri = $derived(readDestination(ed, address));

	function change(
		index: number,
		mutate: (row: PageNode[], rows: PageNode[][]) => void,
		key?: string
	) {
		const current = ed.find(section.id)?.node;
		if (!current || current.preset !== kind) return false;
		const children = current.children ?? [];
		const rows = feature
			? [children.filter((node) => !photoNode(node) && !splitSide(node.style))]
			: groups(children, width, buttonNode);
		if (index > rows.length) return false;
		if (!rows[index]) rows.push([]);
		function pad(row: PageNode[]) {
			const missing = width - row.filter((node) => !buttonNode(node)).length;
			if (missing > 0) row.splice(width - missing, 0, ...blank(missing));
		}
		pad(rows[index]);
		mutate(rows[index], rows);
		// A partial legacy tail must not swallow fields from a row moved after it.
		if (!feature && rows.length > 1) pad(rows[rows.length - 2]);
		const next = rows.flat();
		if (feature) next.push(...children.filter((node) => photoNode(node) || splitSide(node.style)));
		return ed.replaceBlock({ ...current, children: next }, undefined, key);
	}
	function write(index: number, col: number, value: string) {
		change(
			index,
			(row) => {
				const node = row[col];
				if (node?.content?.$type !== 'page.atmo.content#text') return;
				row[col] = { ...node, content: { ...node.content, text: value } } as PageNode;
			},
			`text:${index}:${col}`
		);
	}
	async function arrange(index: number, by: number) {
		const before = count;
		const target = index < 0 ? Math.max(before, dismissed ? 0 : 1) : index + by;
		if (index < 0) {
			if (
				!change(0, (_, rows) => {
					if (target) rows.push(blank(width));
				})
			)
				return;
		} else if (
			before &&
			!change(index, (row, rows) => {
				rows.splice(index, 1);
				if (by) rows.splice(target, 0, row);
			})
		)
			return;
		if (by) return; // OrderHandle restores focus to the moved grip.
		if (index >= 0 && before <= 1) dismissed = true;
		await tick();
		if (!count) return root.querySelector<HTMLButtonElement>('[data-add-entry]')?.focus();
		root
			.querySelectorAll<HTMLTextAreaElement>('[data-first]')
			[Math.min(target, Math.max(count - 1, 0))]?.focus();
	}
	function rename(index: number, id: string, value: string) {
		change(
			index,
			(row) => {
				const node = row.find((n) => n.id === id);
				if (node?.content?.$type !== 'page.atmo.content#link') return;
				row[row.indexOf(node)] = {
					...node,
					content: { ...node.content, title: value }
				} as PageNode;
			},
			`label:${id}`
		);
	}
	export function addContent() {
		if (!feature) {
			void arrange(-1, 0);
		} else if ((section.children ?? []).filter(buttonNode).length < 3) {
			edit(0);
		} else {
			ed.say('This section can have up to three buttons.');
		}
	}
	function edit(index: number, link?: Leaf) {
		editing = { index, id: link?.id, page: ed.open, section: section.id };
		address = link ? href(link) : '';
		title = text(link) || (link ? destinationLabel(ed, href(link)) : '');
		invalid = false;
	}
	function save(remove = false) {
		const target = editing;
		if (!target || target.page !== ed.open || target.section !== section.id) return;
		const url = uri;
		// A page needs no label of its own: it starts with the page's title.
		if (!remove && !title.trim() && url) title = linkedPage(ed, url)?.title ?? '';
		if (!remove && (!url || url.length > 2000 || !title.trim())) {
			invalid = true;
			return;
		}
		if (
			change(target.index, (row) => {
				const pos = row.findIndex((node) => node.id === target.id && buttonNode(node));
				if (target.id && pos < 0) return;
				if (remove) {
					if (pos >= 0) row.splice(pos, 1);
					return;
				}
				const old = row[pos];
				const node: PageNode = {
					...old,
					id: old?.id ?? `action-${crypto.randomUUID()}`,
					kind: 'leaf',
					content: {
						...(old?.content?.$type === 'page.atmo.content#link' ? old.content : {}),
						$type: 'page.atmo.content#link',
						uri: url as `${string}:${string}`,
						title: title.trim()
					},
					presentation: { ...old?.presentation, $type: 'page.atmo.presentation#button' }
				};
				if (pos < 0) row.push(node);
				else row[pos] = node;
			})
		)
			editing = undefined;
	}
	function choose() {
		picker = { page: ed.open, id: section.id, kind };
		input?.click();
	}
	function upload() {
		if (!input) return;
		const file = input.files?.[0];
		input.value = '';
		if (file && picker?.id === section.id) attachPhoto(ed, picker, file);
	}
	// The split photo's page link, shown and changed where it is published.
	const coverUri = $derived(typeof options.projectPage === 'string' ? options.projectPage : '');
	const coverPage = $derived(coverUri ? linkedPage(ed, coverUri) : undefined);
	const coverPages = $derived(pageChoices(ed, coverUri));
	let coverAnchor = $state<HTMLButtonElement>();
	let coverOpen = $state(false);
	function dropped(file: File) {
		attachPhoto(ed, { page: ed.open, id: section.id, kind }, file);
	}
</script>

{#snippet photoActions()}
	{@const photoLabel = photo ? 'Replace photo' : 'Add photo'}
	<button
		class="card-action"
		type="button"
		title={photoLabel}
		aria-label={photoLabel}
		onclick={choose}
	>
		<Icon img={Photo} size={16} />
	</button>
	{#if photo}
		<button
			class="card-action"
			type="button"
			title="Remove photo"
			aria-label="Remove photo"
			onclick={() => photo && ed.remove(photo.id)}
		>
			<Icon img={Trash2} size={16} />
		</button>
	{/if}
{/snippet}
{#snippet addEntry()}
	<button class="small" data-add-entry type="button" onclick={addContent}>
		<Icon img={Plus} size={16} />Add {label}
	</button>
{/snippet}
{#snippet editor()}
	{#if feature}<input
			hidden
			type="file"
			aria-label="Choose photo"
			bind:this={input}
			accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
			onchange={upload}
		/>{/if}
	<View
		{items}
		{kind}
		options={draftPosition !== undefined
			? { ...options, phonePosition: draftPosition }
			: draftWidth === undefined
				? options
				: { ...options, photoWidth: draftWidth }}
		id={section.id}
		isMobile={phone}
	>
		{#snippet card(side)}
			{@const node = sideNode(side)}
			{#if node}
				{#key node.id}
					<RowCard
						bind:this={cards[node.id]}
						{ed}
						{node}
						{touch}
						{onkey}
						leaf={leaves.get(node.id) ?? null}
					/>
				{/key}
			{/if}
		{/snippet}
		{#snippet divider()}
			<Adjust
				label={sideNode('media') ? 'Column width' : 'Photo width'}
				min={28}
				max={68}
				value={photoWidth}
				unit="%"
				stops={[38, 50, 62]}
				reversed={look.side === 'right'}
				measure={measureSplit}
				preview={(v) => (draftWidth = v)}
				commit={(v) => ed.setBlock(section, { photoWidth: v })}
			/>
		{/snippet}
		{#snippet field(index, col, value, name, hint)}
			{#if timeline && col === 0}<DatePicker
					{value}
					select={(date) => write(index, col, date)}
				/>{/if}
			<span class="field">
				<span aria-hidden="true">{value || hint}&#8203;</span>
				<textarea
					class="inline-copy"
					data-first={col === 0 ? '' : undefined}
					aria-label={name}
					rows="1"
					placeholder={hint}
					{value}
					maxlength={col === width - 1 ? 6000 : 300}
					oninput={(event) => write(index, col, event.currentTarget.value)}></textarea>
			</span>
		{/snippet}
		{#snippet actions(index, links)}
			{#each links as link, i (link.id)}
				<span
					class={[
						'story-action group/action relative',
						timeline
							? 'underline underline-offset-4'
							: i === 0
								? 'story-primary'
								: 'story-secondary'
					]}
				>
					<ActionLabel {link} {timeline}>
						<span class="field action-text">
							<span aria-hidden="true">
								{text(link) || (timeline ? 'Link text' : 'Button text')}
							</span><textarea
								rows="1"
								maxlength={300}
								aria-label={timeline ? 'Edit link text' : 'Edit button text'}
								placeholder={timeline ? 'Link text' : 'Button text'}
								value={text(link)}
								oninput={(e) => rename(index, link.id, e.currentTarget.value)}
								onkeydown={(e) => {
									if (e.key === 'Enter' && !e.isComposing) {
										e.preventDefault();
										e.currentTarget.blur();
									}
								}}></textarea>
						</span>
					</ActionLabel><button
						type="button"
						class="card-action context-action compact edit-link absolute -top-3 -right-3 z-10 group-focus-within/action:opacity-100! group-hover/action:opacity-100! pointer-fine:opacity-0"
						aria-label="Change URL"
						title={destinationLabel(ed, href(link))}
						onclick={() => edit(index, link)}
					>
						<Icon img={Link} size={15} /><span class="action-label">Edit link</span>
					</button>
				</span>
			{/each}
			{#if !(phone && kind === 'hero') && links.length < (timeline ? 1 : 3)}
				{@const name = timeline ? 'Add link' : 'Add button'}
				<!-- Beside existing actions it takes no room, so wrapping matches Preview. -->
				<span class={['add-action', links.length && 'beside']}>
					<button
						type="button"
						class="plus"
						aria-label={name}
						title={name}
						onclick={() => edit(index)}
					>
						<Icon img={Plus} size={16} />
					</button>
				</span>{/if}
		{/snippet}
		{#snippet photoControl(hasPhoto)}
			<!-- Dropping an image file anywhere on the photo replaces it. -->
			<span hidden use:photoDrop={{ parent: true, replace: dropped }}></span>
			{#if hasPhoto && photo}
				{#key `${photo.id}:${phone}`}<InlineCrop
						{ed}
						node={photo}
						placement="feature"
						decorative={kind === 'hero'}
						phone={phone ? { frame: look.phoneFrame, change: changePhone } : undefined}
						actions={photoActions}
					/>{/key}
			{:else if kind === 'hero'}
				<div class="absolute top-3 right-3 z-10 flex gap-1.5">{@render photoActions()}</div>
			{/if}
			{#if phone && kind === 'hero'}
				<div class="absolute top-3 left-[3.1rem] z-10 flex gap-1">
					{#if (section.children?.filter(buttonNode).length ?? 0) < 3}
						<button
							class="card-action"
							type="button"
							title="Add button"
							aria-label="Add button"
							onclick={() => edit(0)}
						>
							<Icon img={Link} size={16} />
						</button>
					{/if}
				</div>
				<PhonePosition
					shared={look.position}
					position={look.phonePosition}
					preview={(v) => (draftPosition = v)}
					commit={(phonePosition) => ed.setBlock(section, { phonePosition })}
				/>
			{/if}
			{#if kind === 'split' && hasPhoto && (coverUri || coverPages.length)}
				{@const label = coverUri ? (coverPage?.title ?? 'Missing page') : 'Link to a page'}
				<button
					type="button"
					class={['cover-link', !coverUri && 'empty']}
					bind:this={coverAnchor}
					aria-label={coverUri ? `Photo link: ${label}` : label}
					aria-expanded={coverOpen}
					onclick={() => (coverOpen = !coverOpen)}
				>
					{#if !coverUri}<Icon img={Link} size={15} />{/if}{label}
				</button>
			{/if}
			{#if kind === 'split'}
				{#if !hasPhoto}<button
						class="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-2 text-sm font-medium hover:bg-current/5"
						type="button"
						onclick={choose}
					>
						<Icon img={Photo} size={32} />Add photo
					</button>
				{/if}
			{/if}
		{/snippet}
		{#snippet tools(index)}
			{#if index < 0}<div class="mt-4">{@render addEntry()}</div>
			{:else}
				<div class="tools">
					{#if count > 1}
						<OrderHandle {index} {count} {label} onmove={(from, to) => arrange(from, to - from)} />
					{/if}
					<button
						type="button"
						title={`Remove ${label}`}
						aria-label={`Remove ${label}`}
						onclick={() => arrange(index, 0)}
					>
						<Icon img={Trash2} size={15} />
					</button>
				</div>
			{/if}
		{/snippet}
	</View>
{/snippet}
<div bind:this={root} use:watchColumns>
	{#if !feature && dismissed && !count}
		{@render addEntry()}
	{:else}
		{@render editor()}
	{/if}
</div>

{#if coverOpen}
	<Sheet title="Photo link" anchor={coverAnchor} toggleAnchor bind:open={coverOpen}>
		<Select
			aria-label="Photo link"
			value={coverUri}
			onchange={(event) => {
				ed.setBlock(section, { projectPage: event.currentTarget.value || undefined });
				coverOpen = false;
			}}
		>
			<option value="">None</option>
			{#if coverUri && !coverPage}<option value={coverUri} disabled>Missing page</option>{/if}
			{#each coverPages as page (page.uri)}<option value={page.uri}>{page.title}</option>{/each}
		</Select>
	</Sheet>
{/if}

{#if editing}
	<Modal
		title={`${editing.id ? 'Edit' : 'Add'} ${timeline ? 'link' : 'button'}`}
		bind:open={
			() => true,
			(open) => {
				if (!open) editing = undefined;
			}
		}
	>
		<form
			class="grid gap-4"
			onsubmit={(event) => {
				event.preventDefault();
				save();
			}}
		>
			{#if !editing.id}<label class="grid gap-1.5 text-sm font-medium">
					{timeline ? 'Link text' : 'Button text'}<Input
						data-autofocus
						maxlength={300}
						bind:value={title}
						aria-invalid={invalid && !title.trim()}
					/>
				</label>{/if}
			<Destination {ed} bind:address invalid={invalid && (!uri || uri.length > 2000)} />
			{#if invalid && (!uri || uri.length > 2000 || !title.trim())}<p
					role="alert"
					class="text-sm text-red-600 dark:text-red-400"
				>
					{!title.trim() ? 'Enter a label.' : 'Enter a valid address, like example.com.'}
				</p>{/if}
			<div class="flex items-center justify-end gap-2">
				{#if editing.id}<Button
						type="button"
						class="mr-auto"
						variant="ghost"
						onclick={() => save(true)}
					>
						Remove
					</Button>{/if}
				<Button type="button" variant="ghost" onclick={() => (editing = undefined)}>
					Cancel
				</Button><Button type="submit">Save</Button>
			</div>
		</form>
	</Modal>
{/if}

<style>
	.field {
		display: grid;
		min-width: 0;
		text-wrap: wrap;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	/* Template whitespace beside a field is not content. Under the copy's pre-wrap it would
	   take a line of its own above every title and description. */
	:global(.copy > *):has(> .field:not(.action-text)) {
		white-space: normal;
	}
	/* Inline, as Preview lays out the label: a grid track can wrap a short word in Firefox. */
	.field.action-text,
	.field.action-text > span {
		display: inline;
	}
	/* A few pixels to spare: Firefox wraps a textarea exactly as wide as its text. */
	.action-text textarea {
		position: absolute;
		inset: 0 -0.25rem;
		width: calc(100% + 0.5rem);
		cursor: text;
	}
	.add-action {
		display: inline-flex;
	}
	/* Where the published caption sits, so the page link is visible while editing. */
	.cover-link {
		position: absolute;
		left: clamp(0.75rem, 2cqw, 1.5rem);
		bottom: clamp(0.75rem, 2cqw, 1.5rem);
		z-index: 2;
		display: inline-flex;
		align-items: center;
		gap: 0.5em;
		max-width: calc(100% - 7rem);
		padding: 0.6em 0.85em;
		background: var(--theme-page-bg);
		color: var(--theme-text);
		font-weight: 600;
		line-height: 1.25;
		text-align: left;
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	.cover-link:not(.empty)::after {
		content: '→' / '';
		margin-left: 0.5em;
		font: 1.35em/1 system-ui;
	}
	.cover-link.empty {
		opacity: 0;
		font-size: 0.8125rem;
		border-radius: 999px;
	}
	:global([data-story='split'] .media:is(:hover, :focus-within)) .cover-link.empty,
	.cover-link[aria-expanded='true'] {
		opacity: 1;
	}
	:global([data-story='split'] .media:has(.reposition)) .cover-link {
		display: none;
	}
	@media (pointer: coarse) {
		.cover-link.empty {
			opacity: 1;
		}
	}
	.add-action.beside {
		position: relative;
		width: 0;
		margin-left: -0.65rem;
	}
	.add-action.beside .plus {
		position: absolute;
		top: 50%;
		left: 0.35rem;
		translate: 0 -50%;
	}
	.plus {
		display: inline-grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: 999px;
		cursor: pointer;
		opacity: 0.7;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 22%, transparent);
	}
	/* Alone below the copy it can overlap the photo: keep it legible there. */
	:global(.empty-split) .plus {
		background: var(--theme-page-bg);
	}
	.plus:hover,
	.plus:focus-visible {
		opacity: 1;
		background: color-mix(in srgb, currentColor 10%, transparent);
	}
	.action-text {
		position: relative;
	}
	.field > span,
	textarea {
		grid-area: 1/1;
		min-width: 0;
	}
	.field > span {
		visibility: hidden;
	}
	textarea {
		display: block;
		width: 100%;
		height: 100%;
		font: inherit;
		letter-spacing: inherit;
		text-align: inherit;
		padding: 0;
		resize: none;
		border: 0;
		box-shadow: none;
		overflow: hidden;
		background: none;
		color: inherit;
		outline: none;
		border-radius: 0.2rem;
		overflow-wrap: anywhere;
	}
	textarea:focus {
		box-shadow: none;
	}
	@media (hover: hover) and (pointer: fine) {
		.story-action .edit-link {
			top: -1.65rem;
			max-width: none;
		}
		.story-action:not(:hover, :focus-within) .edit-link {
			pointer-events: none;
		}
	}
	textarea:focus-visible {
		outline: 1px dashed color-mix(in srgb, currentColor 40%, transparent);
		outline-offset: 3px;
	}
	textarea::placeholder {
		color: inherit;
		opacity: 0.62;
	}
	.tools {
		display: flex;
		flex: none;
	}
	/* Preserve whitespace inside the fields, not between the snippet's elements. */
	:global(.stories [data-order-row] :is(h3, p, .label, .date)) {
		white-space: normal;
	}
	:global(.question[data-order-row] .prompt) {
		gap: 0.35rem;
		align-items: flex-start;
	}
	:global(.question[data-order-row] .label) {
		padding-top: 0.25rem;
	}
	:global(li[data-order-row] .date) {
		display: flex;
		align-items: flex-start;
		gap: 0.3rem;
		margin-left: -0.4rem;
	}
	:global(li[data-order-row] .date) .field {
		flex: 1;
	}
	:global(li[data-order-row]) .tools {
		position: absolute;
		right: 0;
		top: 0;
	}
	:global(li[data-order-row]) {
		--actions: 2.4rem;
	}
	:global(li[data-order-row]:has([data-order-handle])) {
		--actions: 4.4rem;
	}
	@container (width < 34rem) {
		:global(li[data-order-row] .date) {
			padding-right: var(--actions);
		}
	}
	@container (width >= 34rem) {
		:global(li[data-order-row] h3) {
			padding-right: var(--actions);
		}
	}
	.small,
	.tools button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.32rem;
		border-radius: 999px;
		cursor: pointer;
		font-size: 0.81rem;
		font-weight: 550;
		line-height: 1.25;
		letter-spacing: normal;
		height: 2.15rem;
		white-space: nowrap;
	}
	.small {
		padding: 0 0.78rem;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 22%, transparent);
	}
	.tools button {
		width: 2.15rem;
		opacity: 0.65;
	}
	.small:hover,
	.tools button:enabled:hover {
		background: color-mix(in srgb, currentColor 10%, transparent);
		opacity: 1;
	}
</style>
