<script lang="ts">
	import { Button, Icon, Input } from '@atmo-dev/kit';
	import { ArrowLeft, ArrowRight, Plus, Trash } from '@sketchyicons/svelte';
	import { everyId, tasksOf } from '@atmo-dev/kit/page-editor/core';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { tick, onDestroy } from 'svelte';
	import { patchBlock } from '#lib/page/blocks.ts';
	import { imageSrc } from '#lib/page/safe.ts';
	import { getPageHost } from '#lib/page/context.ts';
	import type { EditorProps } from '../types.ts';
	import Directory from './Directory.svelte';
	import InlineCrop from '#lib/page-editor/canvas/InlineCrop.svelte';
	import { centered, withFrame } from '#lib/page/image-frame.ts';
	import Designer from './Designer.svelte';
	import { design, designs, destination, siteName, string, type Site } from './model.ts';
	let { ed, section, leaves, kind, options }: EditorProps = $props();
	const buttons = $derived(kind === 'buttons');
	const ring = $derived(kind === 'webring');
	const noun = $derived(buttons ? 'button' : ring ? 'site' : 'neighbor');
	const host = getPageHost();
	const children = $derived(section.children ?? []);
	const items = $derived(children.flatMap((node) => leaves.get(node.id) ?? []));
	let active = $state<string | null>(null);
	let form = $state<HTMLFormElement>();
	let url = $state(''),
		name = $state(''),
		note = $state(''),
		error = $state('');
	let d = $state(design(null));
	let file = $state<File | null>();
	let preview = $state('');
	const index = $derived(children.findIndex((node) => node.id === active));
	const existing = $derived(index >= 0 ? children[index] : undefined);
	const picture = $derived(
		file === undefined && active
			? imageSrc(leaves.get(active)?.item.cardData?.image, host)
			: preview
	);
	const href = $derived(destination(url));
	function clearPhoto() {
		if (preview) URL.revokeObjectURL(preview);
		preview = '';
		file = null;
	}
	onDestroy(clearPhoto);
	function close() {
		clearPhoto();
		active = null;
		error = '';
	}
	export function addContent() {
		if (active === null) void open();
		else focusForm();
	}
	function focusForm() {
		form
			?.querySelector<HTMLInputElement>(buttons && !active ? '[name="label"]' : '[name="address"]')
			?.focus();
	}
	async function open(id = '') {
		close();
		file = undefined;
		const i = children.findIndex((node) => node.id === id);
		const link = children[i]?.content;
		if (id && link?.$type !== 'page.atmo.content#link') return;
		active = id;
		const fields = link?.$type === 'page.atmo.content#link' ? link : undefined;
		url = fields?.uri ?? '';
		name = string(fields?.title);
		note = string(fields?.description);
		d = design(designs(options.designs)[i], i < 0 ? children.length : i);
		await tick();
		focusForm();
	}
	function update(site: Site, field: 'title' | 'description', value: string) {
		if (buttons && !value) return;
		const nodes = children.map((node) => {
			if (node.id !== site.id || node.content?.$type !== 'page.atmo.content#link') return node;
			const content = { ...node.content };
			if (field === 'title') content.title = value || siteName(site.href);
			else if (value) content.description = value;
			else delete content.description;
			return { ...node, content };
		});
		ed.replaceBlock({ ...section, children: nodes }, undefined, `${site.id}:${field}`);
	}
	function rows() {
		return children.map((_, i) => designs(options.designs)[i] ?? design(null, i));
	}
	function build(nodes: PageNode[], styles: unknown[]) {
		const next = { ...section, children: nodes };
		return buttons ? patchBlock(next, { designs: styles }) : next;
	}
	function move(delta: number) {
		if (!existing) return;
		const nodes = [...children],
			styles = rows();
		if (delta === 0) {
			nodes.splice(index, 1);
			styles.splice(index, 1);
		} else {
			nodes.splice(index + delta, 0, ...nodes.splice(index, 1));
			styles.splice(index + delta, 0, ...styles.splice(index, 1));
		}
		if (!ed.replaceBlock(build(nodes, styles))) error = 'Could not update this collection.';
		else if (!delta) close();
	}
	function save(event: SubmitEvent) {
		event.preventDefault();
		if (!href) {
			error = 'Enter a website or @handle, like @alex.example.';
			return;
		}
		if (buttons && !name.trim()) {
			error = 'Give the button a label.';
			return;
		}
		if (active && !existing) {
			error = 'This entry was removed.';
			return;
		}
		const id = active || `site-${crypto.randomUUID()}`;
		const original = existing?.content;
		if (original && original.$type !== 'page.atmo.content#link') return;
		const content = {
			...original,
			$type: 'page.atmo.content#link' as const,
			uri: href as `${string}:${string}`,
			title: name.trim() || siteName(href)
		};
		if (note.trim()) content.description = note.trim();
		else delete content.description;
		if (file !== undefined) delete content.image;
		const nodes = [...children],
			styles = rows();
		const pos = existing ? index : nodes.length;
		const node: PageNode = { ...existing, kind: 'leaf', id, content };
		nodes[pos] = file === undefined ? node : withFrame(node, { ...centered, ratio: 'original' });
		styles[pos] = $state.snapshot(d);
		const tasks = tasksOf(ed.doc, ed.page, everyId([section])).filter(
			(t) => file === undefined || t.node !== id || !('field' in t) || t.field !== 'content.image'
		);
		const upload = file && URL.createObjectURL(file);
		if (upload)
			tasks.push({
				kind: 'uploadImage',
				node: id,
				page: ed.page.key ?? ed.open,
				field: 'content.image',
				url: upload
			});
		if (ed.replaceBlock(build(nodes, styles), tasks)) close();
		else {
			if (upload) URL.revokeObjectURL(upload);
			error = 'Could not save this entry.';
		}
	}
</script>

<div class="grid min-w-0 gap-3" data-community={kind}>
	{#if active === null}
		<Directory
			{kind}
			{items}
			{options}
			edit={{ open, update, rename: (title) => ed.setBlock(section, { title }, 'ring-name') }}
		>
			{#snippet cropControl(site)}
				{@const node = children.find((n) => n.id === site.id)}
				{#if node}<InlineCrop {ed} {node} placement="portrait" />{/if}
			{/snippet}
		</Directory>
		{#if ring && children.length > 1}<p class="text-center text-xs opacity-70">
				First site is next · Last site is previous
			</p>{/if}
		<button
			type="button"
			class="hover:bg-accent-500/5 hover:text-accent-600 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-current/30 text-sm font-medium"
			onclick={addContent}
		>
			<Icon img={Plus} size={16} />{buttons
				? 'Make an 88 × 31 button'
				: ring
					? 'Add a site'
					: 'Add a neighbor'}
		</button>
	{:else}
		<form
			bind:this={form}
			onsubmit={save}
			class="bg-base-50 dark:bg-base-950 text-base-950 dark:text-base-50 border-base-300 dark:border-base-700 mx-auto grid w-full max-w-xl min-w-0 gap-3 rounded-2xl border p-3 text-sm"
			style="container-type:inline-size"
		>
			<div class="flex min-w-0 items-center gap-3">
				{#if !buttons && !ring}
					<label
						class="bg-base-200 dark:bg-base-800 relative grid size-16 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full text-xs font-medium focus-within:outline-2"
					>
						{#if picture}<img
								src={picture}
								alt=""
								class="absolute inset-0 size-full object-cover"
							/>{:else}+ Photo{/if}
						<input
							type="file"
							aria-label="Neighbor picture"
							class="absolute inset-0 size-full cursor-pointer opacity-0"
							accept="image/png,image/jpeg,image/webp,image/gif"
							onchange={(e) => {
								const picked = e.currentTarget.files?.[0];
								if (!picked) return;
								if (!/^image\/(png|jpeg|webp|gif)$/.test(picked.type)) {
									error = 'Choose a PNG, JPEG, WebP or GIF.';
									return;
								}
								clearPhoto();
								file = picked;
								preview = URL.createObjectURL(picked);
								error = '';
							}}
						/>
					</label>
				{/if}
				<div class="grid min-w-0 flex-1 gap-2">
					{#if buttons && !existing}<Input
							name="label"
							aria-label="Button label"
							placeholder="Button label"
							bind:value={name}
							maxlength={22}
						/>{/if}
					<Input
						name="address"
						aria-label="Website or @handle"
						autocomplete="off"
						placeholder="Website or @handle"
						bind:value={url}
						maxlength={1500}
					/>
					{#if !buttons && !existing}<Input
							name="label"
							aria-label="Name"
							placeholder={href ? siteName(href) : 'Name'}
							bind:value={name}
							maxlength={90}
						/>{/if}
				</div>
			</div>
			{#if picture && !buttons && !ring}<button
					type="button"
					class="justify-self-start text-xs underline"
					onclick={clearPhoto}
				>
					Remove picture
				</button>{/if}
			{#if buttons}<Designer
					bind:d
					label={name}
					{href}
				/>{:else if !ring && (!existing || options.layout === 'avatars' || options.layout === 'badges')}
				<Input
					aria-label="Note"
					placeholder="A note about them"
					bind:value={note}
					maxlength={240}
				/>
			{/if}
			{#if url.startsWith('@') && href}<p class="text-xs opacity-75">
					Links to their Bluesky profile.
				</p>{/if}
			{#if error}<p role="alert" class="text-sm">{error}</p>{/if}
			<div class="flex flex-wrap items-center gap-1">
				{#if existing}
					<Button
						type="button"
						size="sm"
						variant="ghost"
						aria-label="Remove {noun}"
						onclick={() => move(0)}
					>
						<Icon img={Trash} size={16} />
					</Button>
					{#if children.length > 1}
						<Button
							type="button"
							size="sm"
							variant="ghost"
							aria-label="Move earlier"
							disabled={!index}
							onclick={() => move(-1)}
						>
							<Icon img={ArrowLeft} size={16} />
						</Button>
						<Button
							type="button"
							size="sm"
							variant="ghost"
							aria-label="Move later"
							disabled={index === children.length - 1}
							onclick={() => move(1)}
						>
							<Icon img={ArrowRight} size={16} />
						</Button>
					{/if}{/if}
				<div class="ml-auto flex gap-1">
					<Button variant="ghost" size="sm" type="button" onclick={close}>Cancel</Button>
					<Button type="submit" size="sm">{existing ? 'Save' : `Add ${noun}`}</Button>
				</div>
			</div>
		</form>
	{/if}
</div>
