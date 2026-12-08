<script lang="ts">
	/**
	 * A links section: the column of links as the page shows it, each with a handle to reorder
	 * (drag, or arrow keys), and a row of icons below. A click opens a link's fields; the field at
	 * the end adds one. Nodes the editor does not know are shown as published, moved and removed
	 * only.
	 */
	import { Icon } from '@atmo-dev/kit';
	import GripVertical from '@sketchyicons/svelte/icons/grip-vertical';
	import Plus from '@sketchyicons/svelte/icons/plus';
	import Trash from '@sketchyicons/svelte/icons/trash-2';
	import { tick } from 'svelte';
	import { safeLinkHref } from '@atmo-dev/kit/urls';
	import { detectPlatform, platformsData } from '#lib/cards/social/BigSocialCard/index.ts';
	import { buttonClass } from '#lib/components/site/Button.svelte';
	import { toast } from '#lib/components/ui/toast.ts';
	import type { AnyNode } from '../../item.ts';
	import Row from '../../view/Row.svelte';
	import {
		addLink,
		changeLook,
		editableUri,
		findLink,
		iconRowOf,
		isIconRow,
		isLink,
		linkFields as readFields,
		lookFor,
		lookOf as readLook,
		LOOKS,
		moveLink,
		newLink,
		removeLink,
		setFields,
		titleFor,
		type LinkContext,
		type Look
	} from '../links.ts';
	import type { SectionEditorProps } from '../sections.ts';
	import { everyId } from '../stack.ts';
	import { sectionsOf } from '../tree.ts';
	import Sortable from '../ui/Sortable.svelte';

	let { node: column, page, onchange, leafOf, onactivate }: SectionEditorProps = $props();

	// The node is a plain record: a change bumps `rev`, and what is shown is read again.
	let rev = $state(0);
	const changed = () => {
		rev++;
		onchange();
	};
	// Reads of a node's fields go through `rev`, so the view follows every write.
	const linkFields = (node: AnyNode) => (void rev, readFields(node));
	const lookOf = (node: AnyNode) => (void rev, readLook(node));
	const children = $derived.by(() => {
		void rev;
		return (column.children ?? []).filter((node) => !isIconRow(node));
	});
	const icons = $derived.by(() => {
		void rev;
		return iconRowOf(column)?.children ?? [];
	});

	const ctx = (): LinkContext => ({
		taken: everyId(sectionsOf(page.value)),
		detectPlatform
	});

	let open: string | null = $state(null);
	let adding = $state('');
	let addInput: HTMLInputElement | undefined = $state();

	/** Fills in the title of a new link from its page, unless it was edited by then. */
	async function fetchTitle(id: string, guess: string) {
		const uri = linkFields(findLink(column, id) ?? { id }).uri;
		if (!/^https?:/.test(uri)) return;
		try {
			const response = await fetch(`/api/links?link=${encodeURIComponent(uri)}`);
			if (!response.ok) return;
			const title = ((await response.json()) as { title?: string }).title?.trim();
			const node = findLink(column, id);
			if (!title || !node || linkFields(node).title !== guess) return;
			setFields(node, { title }, detectPlatform);
			changed();
		} catch {
			// The guess stays.
		}
	}

	export function add(raw: string, look?: Look): boolean {
		const value = raw.trim();
		if (!value) return false;
		const context = ctx();
		const uri = newLink(column, value, 'card', context)?.content as { uri: string } | undefined;
		if (!uri) {
			toast.error('That is not a link this page can show.');
			return false;
		}
		const chosen = look ?? lookFor(uri.uri, detectPlatform);
		const guess = chosen === 'icon' ? undefined : titleFor(uri.uri);
		const node = newLink(column, value, chosen, context, guess)!;
		addLink(column, node, context.taken);
		changed();
		if (guess) void fetchTitle(node.id, guess);
		return true;
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (add(adding)) {
			adding = '';
			await tick();
			addInput?.focus();
		}
	}

	function remove(id: string) {
		removeLink(column, id);
		if (open === id) open = null;
		changed();
	}

	const platformOf = (node: AnyNode) => {
		const stored = (node.presentation as { platform?: string } | undefined)?.platform;
		return platformsData[stored ?? ''] ? stored! : detectPlatform(linkFields(node).uri);
	};
	const labelOf = (node: AnyNode) =>
		isLink(node)
			? (linkFields(node).title ?? titleFor(linkFields(node).uri))
			: (leafOf(node.id)?.item.cardData.title ?? 'item');
</script>

{#snippet fields(node: AnyNode)}
	{@const link = linkFields(node)}
	{@const look = lookOf(node)}
	<div
		class="border-base-200 dark:border-base-800 bg-base-50 dark:bg-base-900 mt-2 grid gap-3 rounded-2xl border p-3"
	>
		<div role="radiogroup" aria-label="Look" class="flex gap-1">
			{#each LOOKS as option (option.value)}
				<button
					type="button"
					role="radio"
					aria-checked={look === option.value}
					class={[
						'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
						look === option.value
							? 'bg-base-900 dark:bg-base-50 text-base-50 dark:text-base-900'
							: 'text-base-600 dark:text-base-400 hover:bg-base-200 dark:hover:bg-base-800'
					]}
					onclick={() => {
						changeLook(column, node.id, option.value, ctx());
						changed();
					}}
				>
					{option.label}
				</button>
			{/each}
		</div>
		{#if editableUri(link.uri)}
			<label class="grid gap-1 text-xs">
				<span class="text-base-600 dark:text-base-400">Link</span>
				<input
					class="field"
					value={link.uri}
					onchange={(event) => {
						const message = setFields(
							node,
							{ uri: event.currentTarget.value },
							detectPlatform
						);
						if (message) {
							toast.error(message);
							event.currentTarget.value = linkFields(node).uri;
						}
						changed();
					}}
				/>
			</label>
		{/if}
		<label class="grid gap-1 text-xs">
			<span class="text-base-600 dark:text-base-400">{look === 'icon' ? 'Label' : 'Title'}</span>
			<input
				class="field"
				value={link.title ?? ''}
				placeholder={titleFor(link.uri)}
				oninput={(event) => {
					setFields(node, { title: event.currentTarget.value }, detectPlatform);
					changed();
				}}
			/>
		</label>
		{#if look === 'card'}
			<label class="grid gap-1 text-xs">
				<span class="text-base-600 dark:text-base-400">Description</span>
				<input
					class="field"
					value={link.description ?? ''}
					oninput={(event) => {
						setFields(node, { description: event.currentTarget.value }, detectPlatform);
						changed();
					}}
				/>
			</label>
		{/if}
	</div>
{/snippet}

{#snippet preview(node: AnyNode)}
	{@const link = linkFields(node)}
	{@const look = lookOf(node)}
	{#if look === 'button'}
		<span class={[buttonClass({ size: 'lg' }), 'rounded-card w-full py-3']}>
			{link.title || titleFor(link.uri)}
		</span>
	{:else}
		<span
			class="bg-base-200/50 dark:bg-base-950/50 rounded-card flex w-full flex-col gap-1 px-5 py-4 text-left"
		>
			<span class="text-base-900 dark:text-base-50 font-semibold">
				{link.title || titleFor(link.uri)}
			</span>
			{#if link.description}
				<span class="text-base-600 dark:text-base-400 text-sm">{link.description}</span>
			{/if}
		</span>
	{/if}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	id={column.id}
	data-section-editor="links"
	class="flex flex-col gap-3"
	onfocusin={onactivate}
	onpointerdown={onactivate}
>
	<Sortable
		items={children}
		class="flex flex-col gap-3"
		label={labelOf}
		onmove={(id, index) => {
			moveLink(column, id, { index });
			changed();
		}}
	>
		{#snippet row(node, { handle, dragging })}
			<div
				data-link={node.id}
				class={['group/link flex items-start gap-1', dragging && 'opacity-90 drop-shadow-lg']}
			>
				<button
					{...handle}
					class={[
						handle.class,
						'text-base-400 hover:text-base-700 dark:hover:text-base-200 focus-visible:outline-accent-500 mt-3 shrink-0 rounded-md p-1 focus-visible:outline-2'
					]}
				>
					<Icon img={GripVertical} size={16} />
				</button>
				<div class="min-w-0 flex-1">
					{#if isLink(node)}
						<button
							type="button"
							class="block w-full cursor-pointer text-left"
							aria-expanded={open === node.id}
							aria-label="Edit {labelOf(node)}"
							onclick={() => (open = open === node.id ? null : node.id)}
						>
							{@render preview(node)}
						</button>
						{#if open === node.id}
							{@render fields(node)}
						{/if}
					{:else}
						{@const leaf = leafOf(node.id)}
						<div inert class="opacity-90" data-atmo-readonly={node.id}>
							{#if leaf}
								<Row {leaf} />
							{:else}
								<span
									class="bg-base-200/50 dark:bg-base-950/50 rounded-card text-base-500 block px-5 py-4 text-sm"
								>
									Unsupported content
								</span>
							{/if}
						</div>
					{/if}
				</div>
				<button
					type="button"
					class="text-base-400 hover:text-base-700 dark:hover:text-base-200 mt-3 shrink-0 rounded-md p-1 opacity-0 group-focus-within/link:opacity-100 group-hover/link:opacity-100 pointer-coarse:opacity-100"
					aria-label="Delete {labelOf(node)}"
					onclick={() => remove(node.id)}
				>
					<Icon img={Trash} size={16} />
				</button>
			</div>
		{/snippet}
	</Sortable>

	{#if icons.length}
		<Sortable
			horizontal
			items={icons}
			class="flex flex-wrap items-center justify-center gap-2 pt-1"
			label={labelOf}
			onmove={(id, index) => {
				moveLink(column, id, { index });
				changed();
			}}
		>
			{#snippet row(node, { handle })}
				{@const platform = platformOf(node)}
				{@const data = platform ? platformsData[platform] : undefined}
				<div data-link={node.id} class="group/icon relative">
					{#if isLink(node)}
						<button
							{...handle}
							onclick={() => (open = open === node.id ? null : node.id)}
							aria-label="{labelOf(node)}: edit, or move with the arrow keys"
							aria-expanded={open === node.id}
							class={[
								handle.class,
								'flex size-11 items-center justify-center rounded-full p-3 [&_svg]:size-full [&_svg]:fill-white',
								open === node.id && 'ring-accent-500 ring-2 ring-offset-2',
								!data && 'bg-base-300 dark:bg-base-700'
							]}
							style:background-color={data ? `#${data.hex}` : undefined}
						>
							{#if data}
								{@html data.svg}
							{:else}
								<span class="text-base-900 dark:text-base-50 text-xs font-semibold">
									{(linkFields(node).title ?? titleFor(linkFields(node).uri)).slice(0, 2)}
								</span>
							{/if}
						</button>
					{:else}
						<button {...handle} class={[handle.class, 'block']}>
							<span inert class="pointer-events-none block">
								{#if leafOf(node.id)}<Row leaf={leafOf(node.id)!} compact />{/if}
							</span>
						</button>
					{/if}
					<button
						type="button"
						class="bg-base-50 dark:bg-base-900 border-base-200 dark:border-base-700 text-base-600 dark:text-base-300 absolute -top-1.5 -right-1.5 hidden rounded-full border p-0.5 group-focus-within/icon:block group-hover/icon:block"
						aria-label="Delete {labelOf(node)}"
						onclick={() => remove(node.id)}
					>
						<Icon img={Trash} size={12} />
					</button>
				</div>
			{/snippet}
		</Sortable>
		{#if open && icons.some((node) => node.id === open)}
			{@const node = icons.find((entry) => entry.id === open)!}
			<div class="mx-auto w-full max-w-sm">
				<p class="text-base-600 dark:text-base-400 truncate px-1 text-xs">
					<a href={safeLinkHref(linkFields(node).uri)} target="_blank" rel="noopener noreferrer">
						{linkFields(node).uri}
					</a>
				</p>
				{@render fields(node)}
			</div>
		{/if}
	{/if}

	<form class="flex items-center gap-2 pl-7" onsubmit={submit}>
		<input
			bind:this={addInput}
			bind:value={adding}
			class="field flex-1"
			placeholder="Paste a link to add"
			aria-label="Add a link"
			inputmode="url"
			autocomplete="off"
		/>
		<button
			type="submit"
			aria-label="Add link"
			class="bg-base-900 dark:bg-base-50 text-base-50 dark:text-base-900 disabled:bg-base-300 dark:disabled:bg-base-700 flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-medium"
			disabled={!adding.trim()}
		>
			<Icon img={Plus} size={16} />
			Add
		</button>
	</form>
</div>
