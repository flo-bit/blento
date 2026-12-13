<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Icon, Input, Modal } from '@atmo-dev/kit';
	import OrderHandle from '#lib/page-editor/ui/OrderHandle.svelte';
	import DatePicker from './DatePicker.svelte';
	import { Plus, Trash2, Link, Replace, Image as Photo } from '@sketchyicons/svelte';
	import { toUri, type PageNode } from '@atmo-dev/kit/page';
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
	import { splitSide, type SplitSide } from '#lib/page/split.ts';
	let { ed, section, leaves, kind, options, touch, onslot, onkey }: EditorProps = $props();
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
	function sideName(side: SplitSide) {
		if (stacked()) return (side === 'media') === (look.order === 'photo') ? 'top' : 'bottom';
		return (side === 'media') === (look.side === 'left') ? 'left' : 'right';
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
	function changePhone(frame?: ImageFrame, shared?: ImageFrame) {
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
		} else ed.setBlock(section, patch);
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
	const uri = $derived(toUri(address));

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
		title = text(link) || (link ? href(link) : '');
		invalid = false;
	}
	function save(remove = false) {
		const target = editing;
		if (!target || target.page !== ed.open || target.section !== section.id) return;
		const url = uri;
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
</script>

{#snippet photoButton()}
	<button class="small" type="button" onclick={choose}>
		<Icon img={Photo} size={16} />{photo ? 'Replace photo' : 'Add photo'}
	</button>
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
		{#snippet chooseSide(side)}
			<button
				type="button"
				class="change-side card-action"
				class:touch
				aria-label={`Change ${sideName(side)} card`}
				title="Change card"
				onclick={(event) => {
					event.stopPropagation();
					onslot(section, side);
				}}
			>
				<Icon img={Replace} size={15} /> Change card
			</button>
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
								{text(link) || (timeline ? 'Link text' : 'Button text')}&#8203;
							</span>
							<textarea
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
					</ActionLabel>
					<button
						type="button"
						class="card-action absolute -top-3 -right-3 z-10 size-8 group-focus-within/action:opacity-100! group-hover/action:opacity-100! pointer-fine:opacity-0"
						aria-label="Change URL"
						title={href(link)}
						onclick={() => edit(index, link)}
					>
						<Icon img={Link} size={16} />
					</button>
				</span>
			{/each}
			{#if !(phone && kind === 'hero') && links.length < (timeline ? 1 : 3)}<button
					type="button"
					class="small"
					onclick={() => edit(index)}
				>
					<Icon img={Plus} size={15} />{timeline ? 'Add link' : 'Add button'}
				</button>{/if}
			{#if kind === 'hero' && !phone}{@render photoButton()}{/if}
		{/snippet}
		{#snippet photoControl(hasPhoto)}
			{#if hasPhoto && photo}
				{#key `${photo.id}:${phone}`}<InlineCrop
						{ed}
						node={photo}
						placement="feature"
						phone={phone ? { frame: look.phoneFrame, change: changePhone } : undefined}
					/>{/key}
			{/if}
			{#if phone && kind === 'hero'}
				{@const photoLabel = photo ? 'Replace photo' : 'Add photo'}
				<div class="absolute top-3 left-[3.1rem] z-10 flex gap-1">
					<button
						class="card-action"
						type="button"
						title={photoLabel}
						aria-label={photoLabel}
						onclick={choose}
					>
						<Icon img={Photo} size={16} />
					</button>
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
			{#if kind === 'split'}
				{#if !hasPhoto}<button
						class="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-2 text-sm font-medium hover:bg-current/5"
						type="button"
						onclick={choose}
					>
						<Icon img={Photo} size={32} />Add photo
					</button>
				{:else}<div
						class="replace-photo absolute right-3 bottom-3 rounded-full bg-black/70 text-white"
					>
						{@render photoButton()}
					</div>{/if}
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
			<label class="grid gap-1.5 text-sm font-medium">
				URL<Input
					inputmode="url"
					placeholder="example.com"
					autocapitalize="off"
					autocomplete="off"
					maxlength={2000}
					bind:value={address}
					aria-invalid={invalid && (!uri || uri.length > 2000)}
				/>
			</label>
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
	.change-side.card-action {
		display: inline-flex;
		position: absolute;
		z-index: 4;
		left: 50%;
		top: -3rem;
		transform: translateX(-50%);
		width: max-content;
		padding-inline: 0.65rem;
		gap: 0.3rem;
		font-size: 0.75rem;
		font-weight: 500;
		white-space: nowrap;
	}
	:global(.media) .change-side.card-action {
		top: 0.75rem;
		left: 0.75rem;
		transform: none;
	}
	@container (width < 36rem) {
		:global(.media) .change-side.card-action {
			left: 50%;
			transform: translateX(-50%);
		}
	}
	:global(.split:not(:hover, :focus-within)) .change-side:not(.touch) {
		opacity: 0;
	}
	:global([data-split-side]:has(.reposition)) .change-side,
	:global([data-story='split'] .media:has(.reposition)) .replace-photo {
		display: none;
	}
	.field {
		display: grid;
		min-width: 0;
		text-wrap: wrap;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.field.action-text {
		display: inline-grid;
		vertical-align: bottom;
		max-width: 100%;
	}
	.action-text textarea {
		position: absolute;
		inset: 0;
		cursor: text;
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
