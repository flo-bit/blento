<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Icon, Input, Modal } from '@atmo-dev/kit';
	import { ArrowUp, ArrowDown, Plus, Trash2, Link, Image as Photo } from '@sketchyicons/svelte';
	import { toUri, type PageNode } from '@atmo-dev/kit/page';
	import { attachPhoto } from './photo.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import type { EditorProps } from '../types.ts';
	import Adjust from '../adjust.svelte';
	import { appearance, blank, buttonNode, groups, href, photoNode, text } from './story.ts';
	import View from './View.svelte';
	import ActionLabel from './ActionLabel.svelte';
	import PhonePosition from './PhonePosition.svelte';
	import type { ImageFrame } from '#lib/page/image-frame.ts';
	import InlineCrop from '#lib/page-editor/canvas/InlineCrop.svelte';
	let { ed, section, leaves, kind, options }: EditorProps = $props();
	const items = $derived((section.children ?? []).flatMap((node) => leaves.get(node.id) ?? []));
	const feature = $derived(kind === 'hero' || kind === 'split');
	const width = $derived(kind === 'timeline' ? 3 : 2);
	const timeline = $derived(kind === 'timeline');
	const label = $derived(timeline ? 'milestone' : 'question');
	const photo = $derived(section.children?.find(photoNode));
	const count = $derived(groups(section.children ?? [], width, buttonNode).length);
	let root: HTMLDivElement;
	let draftWidth = $state<number>();
	const look = $derived(appearance(options, kind === 'hero'));
	const phone = $derived(ed.arrangement === 'default');
	let draftPosition = $state<number>();
	function changePhone(frame?: ImageFrame) {
		const prior = look.phoneFrame ? (options.phoneFrame as object) : {};
		ed.setBlock(section, {
			phoneFrame: frame ? { ...prior, x: frame.x, y: frame.y, zoom: frame.zoom } : undefined
		});
	}
	const photoWidth = $derived(
		draftWidth ??
			look.photoWidth ??
			(look.proportion === 'small' ? 38 : look.proportion === 'large' ? 62 : 50)
	);
	function measureSplit() {
		const media = root.querySelector('.split > .media')!.getBoundingClientRect().width;
		const copy = root.querySelector('.split > .copy')!.getBoundingClientRect().width;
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
			? [children.filter((node) => !photoNode(node))]
			: groups(children, width, buttonNode);
		if (index > rows.length) return false;
		if (!rows[index]) rows.push([]);
		const row = rows[index];
		const missing = width - row.filter((node) => !buttonNode(node)).length;
		if (missing > 0) row.splice(width - missing, 0, ...blank(missing));
		mutate(row, rows);
		const next = rows.flat();
		if (feature) next.push(...children.filter(photoNode));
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
		const target = index < 0 ? Math.max(count, 1) : index + by;
		if (index < 0) {
			if (!change(0, (_, rows) => rows.push(blank(width)))) return;
		} else if (
			!change(index, (row, rows) => {
				rows.splice(index, 1);
				if (by) rows.splice(target, 0, row);
			})
		)
			return;
		await tick();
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
<div bind:this={root}>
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
		{#snippet divider()}
			<Adjust
				label="Photo width"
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
			{#if index < 0}<button class="small mt-4" type="button" onclick={addContent}>
					<Icon img={Plus} size={16} />Add {label}
				</button>
			{:else if count > 0}
				<div class="tools">
					{#if count > 1}
						{#each [-1, 1] as by (by)}
							{@const name = `Move ${label} ${by === -1 ? 'up' : 'down'}`}
							<button
								type="button"
								aria-label={name}
								title={name}
								disabled={index + by < 0 || index + by >= count}
								onclick={() => arrange(index, by)}
							>
								<Icon img={by === -1 ? ArrowUp : ArrowDown} size={16} />
							</button>
						{/each}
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
		gap: 0.18rem;
		margin-top: 0.55rem;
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
	.tools button:disabled {
		opacity: 0.25;
		cursor: default;
	}
	.small:hover,
	.tools button:enabled:hover {
		background: color-mix(in srgb, currentColor 10%, transparent);
		opacity: 1;
	}
</style>
