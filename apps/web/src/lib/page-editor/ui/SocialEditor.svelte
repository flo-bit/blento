<script lang="ts">
	import { iconOrder } from './icon-order.ts';
	import { Button, Icon, IconButton, Input } from '@atmo-dev/kit';
	import { ArrowLeft, ArrowRight, Image, PenLine, Undo2, Plus, X } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { tick } from 'svelte';
	import SocialMark from '../../page/cards/bigsocial/SocialMark.svelte';
	import { linkName, brand } from '../../page/cards/bigsocial/marks.ts';
	import { compressImage } from '#lib/atproto/image-helper.ts';
	import SocialIcons from '../../page/cards/bigsocial/SocialIcons.svelte';
	import { readSocial, type SocialGroup } from '../../page/social.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { socialBatch, pasteAddresses } from '../social.ts';
	import Sheet from './Sheet.svelte';

	let {
		ed,
		node,
		group,
		row,
		contextual
	}: { ed: EditorState; node: PageNode; group: SocialGroup; row: boolean; contextual: boolean } =
		$props();
	// Keep the popover local to this row. The card's own dots control the group.
	let anchor = $state<HTMLButtonElement | null>(null);
	let index = $state(-1);
	let adding = $derived(index === -1);
	let link = $derived(group.links[index]);
	let address = $state('');
	let file = $state<HTMLInputElement>();
	let field = $state<HTMLInputElement | null>(null);
	let strip = $state<HTMLElement>();
	const batch = $derived(socialBatch(address));
	let loading = $state(false);
	let error = $state('');
	let selected = $derived(ed.selected === node.id);
	let open = $derived(!!anchor && selected && !ed.settingsOpen);
	let width = $state(0);
	// Reserve no space for editing controls. On a tight line, tuck the plus
	// onto the last icon instead of shifting the link under the pointer.
	function hasSpace(size: number) {
		const free = width - group.links.length * (size + 6) + 6 - (row ? 0 : 24);
		const space =
			group.align === 'center' ? free / 2 : group.align === 'start' ? free - (row ? 0 : 40) : 0;
		return space >= 50;
	}

	function choose(i: number, focus = false) {
		if (loading) return;
		index = i;
		address = group.links[i]?.href ?? '';
		error = '';
		void tick().then(() => {
			strip
				?.querySelector('[aria-pressed=true]')
				?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
			if (focus) field?.focus();
		});
	}

	function close() {
		anchor = null;
		loading = false;
		error = '';
	}
	function pick(i: number, button: HTMLButtonElement) {
		if (anchor === button && open) return close();
		close();
		ed.select(node.id);
		anchor = button;
		choose(i);
	}
	function remove(i: number) {
		close();
		const next = readSocial(node);
		if (next.links.length === 1) return ed.remove(node.id);
		next.links.splice(i, 1);
		const message = ed.saveSocial(next, node);
		if (message) return ed.say(message);
		ed.say('Link removed', { label: 'Undo', run: () => ed.undo() });
	}
	function apply() {
		if ('error' in batch || (!adding && batch.links.length !== 1)) {
			error = 'error' in batch ? batch.error : 'Use one address, or press + to add several.';
			return false;
		}
		if (link?.href === batch.links[0].href) return true;
		const next = readSocial(node);
		if (adding) next.links.push(...batch.links);
		else next.links[index] = { ...link, ...batch.links[0] };
		error = ed.saveSocial(next, node) ?? '';
		return !error;
	}
	function move(from: number, to: number, inSheet = false) {
		if (loading) return;
		if (!inSheet) close();
		const next = readSocial(node);
		const [current] = next.links.splice(from, 1);
		next.links.splice(to, 0, current);
		const message = ed.saveSocial(next, node);
		if (message) ed.say(message);
		else if (inSheet) {
			index = to;
			address = current.href;
			void tick().then(() =>
				strip
					?.querySelector('[aria-pressed=true]')
					?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
			);
		} else ed.select(node.id);
	}
	async function upload(image?: File) {
		if (!image || loading) return;
		if (
			!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(image.type) ||
			image.size > 10 * 1024 * 1024
		) {
			error = 'Choose a PNG, JPEG, WebP or GIF under 10 MB.';
			return;
		}
		const current = node,
			button = anchor,
			page = ed.open;
		loading = true;
		try {
			const { blob } = await compressImage(image, 500_000, 256);
			if (ed.open !== page || ed.find(current.id)?.node !== current || !open || anchor !== button)
				return;
			error = ed.saveSocial(group, node, { index, image: blob }) ?? '';
		} catch {
			error = 'Could not read that image.';
		} finally {
			loading = false;
		}
	}
</script>

<div
	use:iconOrder={move}
	bind:clientWidth={width}
	class={['editable', !row && 'size-full', selected && 'selected', open && 'editing']}
>
	<SocialIcons {group} {row} active={open ? index : undefined} onpick={pick}>
		{#snippet actions(i, title, size)}
			{#if contextual && !open}
				<!-- Each mark is already a button for the whole strip. Keep the hint
				     inside its hit area rather than adding a second competing button. -->
				<span
					aria-hidden="true"
					class="link-hint pointer-events-none absolute inset-x-0 bottom-0 z-10 mx-auto w-fit items-center gap-1 rounded-full bg-zinc-950/85 px-1.5 py-1 font-sans text-xs font-medium whitespace-nowrap text-white shadow-sm ring-1 ring-white/30"
				>
					<Icon img={PenLine} size={12} />Edit links
				</span>
			{/if}
			<button
				type="button"
				class={[
					'action remove border-base-300 bg-base-50 text-base-800 dark:border-base-700 dark:bg-base-900 dark:text-base-100 absolute -left-2 size-6 shadow-sm hover:text-red-500',
					row ? '-bottom-1.5' : '-top-1.5'
				]}
				hidden={ed.contentOnly && group.links.length === 1}
				aria-label="Remove icon {i + 1}: {title}"
				onclick={(event) => {
					event.stopPropagation();
					remove(i);
				}}
			>
				<Icon img={X} size={12} />
			</button>
			{#if i === group.links.length - 1}
				{@const spare = hasSpace(size)}
				<button
					type="button"
					aria-label="Add another link"
					aria-expanded={open && adding}
					aria-haspopup="dialog"
					class={[
						'action absolute',
						spare
							? 'text-base-500 hover:bg-base-500/10 hover:text-accent-600 dark:text-base-400 dark:hover:text-accent-300 top-1/2 left-full -translate-y-1/2 border-dashed border-current'
							: 'border-base-300 bg-base-50 text-base-800 dark:text-base-100 dark:bg-base-900 dark:border-base-700 hover:text-accent-500 -right-2 size-7 shadow-sm',
						spare
							? 'ml-1.5 size-11'
							: !row && group.verticalAlign === 'bottom'
								? '-top-1.5'
								: '-bottom-1.5'
					]}
					onclick={(event) => {
						event.stopPropagation();
						pick(-1, event.currentTarget);
					}}
				>
					<Icon img={Plus} size={spare ? 18 : 14} />
				</button>
			{/if}
		{/snippet}
	</SocialIcons>
</div>
{#if anchor}
	<Sheet
		{anchor}
		toggleAnchor
		side="bottom"
		title={adding ? 'Add a social link' : contextual ? 'Edit links' : 'Edit social link'}
		bind:open={
			() => open,
			(value) => {
				if (!value) close();
			}
		}
	>
		<div class="mb-2 flex min-w-0 items-center gap-1">
			<div
				bind:this={strip}
				use:iconOrder={(from, to) => move(from, to, true)}
				class="flex min-w-0 flex-1 gap-1 overflow-x-auto p-1"
			>
				{#each group.links as dest, i (i)}
					<button
						type="button"
						class="hover:bg-base-500/10 aria-pressed:bg-base-500/15 aria-pressed:outline-accent-500 size-11 shrink-0 cursor-pointer rounded-xl p-2.5 aria-pressed:outline-2"
						aria-pressed={i === index}
						title={linkName(dest)}
						aria-label="Select {i + 1}: {linkName(dest)}"
						disabled={loading}
						data-icon-index={i}
						onclick={() => choose(i)}
					>
						<SocialMark platform={dest.platform} image={dest.image} />
					</button>
				{/each}
			</div>
			<IconButton
				type="button"
				class="size-11"
				label="New destination"
				disabled={loading}
				onclick={() => choose(-1, true)}
			>
				<Icon img={Plus} size={18} />
			</IconButton>
		</div>
		<form
			class="grid min-w-0 gap-2"
			onsubmit={(event) => {
				event.preventDefault();
				if (apply()) close();
			}}
		>
			<div class="flex items-center gap-1">
				<Input
					data-autofocus
					bind:ref={field}
					onpaste={pasteAddresses}
					inputmode="url"
					class="min-w-0 flex-1 text-sm"
					autocomplete="off"
					autocapitalize="off"
					aria-label="URL"
					placeholder={adding ? 'Paste one or more links' : 'Paste a link'}
					bind:value={address}
					oninput={() => (error = '')}
					onchange={() => {
						if (!adding) apply();
					}}
				/>
				{#if adding}<Button type="submit" size="sm">
						{'links' in batch && batch.links.length > 1
							? `Add ${batch.links.length} links`
							: 'Add link'}
					</Button>{/if}
			</div>
			{#if error}<p role="alert" class="text-sm text-red-600 dark:text-red-400">{error}</p>
			{:else if adding && 'links' in batch}<p class="text-base-500 text-sm" aria-live="polite">
					{batch.links.map((dest) => brand(dest.platform)?.title ?? 'Link').join(' · ')}
				</p>{/if}
			{#if adding}<Button
					type="button"
					variant="secondary"
					disabled={!address.trim()}
					onclick={() => {
						if (apply()) choose(-1, true);
					}}
				>
					Add and continue
				</Button>{/if}
			{#if link}
				<input
					hidden
					type="file"
					aria-label="Custom icon file"
					accept="image/png,image/jpeg,image/gif,image/webp"
					bind:this={file}
					onchange={(event) => void upload(event.currentTarget.files?.[0])}
				/>
				<div class="flex flex-wrap items-center gap-1">
					<Button
						type="button"
						size="sm"
						variant="secondary"
						disabled={loading}
						onclick={() => {
							if (file) {
								file.value = '';
								file.click();
							}
						}}
					>
						<Icon img={Image} size={16} />{link.image ? 'Replace image' : 'Upload image'}
					</Button>
					{#if group.links.length > 1}
						<div class="ml-auto flex">
							<IconButton
								type="button"
								class="size-11"
								label="Move icon left"
								disabled={loading || index === 0}
								onclick={() => move(index, index - 1, true)}
							>
								<Icon img={ArrowLeft} size={16} />
							</IconButton>
							<IconButton
								type="button"
								class="size-11"
								label="Move icon right"
								disabled={loading || index === group.links.length - 1}
								onclick={() => move(index, index + 1, true)}
							>
								<Icon img={ArrowRight} size={16} />
							</IconButton>
						</div>
					{/if}
					{#if link.image}
						<IconButton
							type="button"
							size="sm"
							disabled={loading}
							label="Restore automatic icon"
							onclick={() => (error = ed.saveSocial(group, node, { index, image: null }) ?? '')}
						>
							<Icon img={Undo2} size={16} />
						</IconButton>
					{/if}
				</div>
				<div class="flex justify-between gap-2">
					<Button
						variant="ghost"
						type="button"
						disabled={loading || (ed.contentOnly && group.links.length === 1)}
						onclick={() => remove(index)}
					>
						Remove link
					</Button><Button type="submit" disabled={loading}>Done</Button>
				</div>
			{/if}
		</form>
	</Sheet>
{/if}

<style>
	.editable:has(:global([data-icon-index='1'])) :global([data-icon-index]) {
		touch-action: none;
	}
	.editable :global([data-lifted]) {
		position: relative;
		z-index: 11;
		cursor: grabbing;
		transition: none;
	}
	@media (prefers-reduced-motion: no-preference) {
		.editable:has(:global([data-lifted])) :global([data-icon-index]:not([data-lifted])) {
			transition: translate 150ms ease-out;
		}
	}
	.link-hint {
		display: none;
		left: 50%;
		right: auto;
		translate: -50% 0;
	}
	:global([data-icon-index]:focus-visible) + .link-hint {
		display: inline-flex;
	}
	@media (hover: hover) and (pointer: fine) {
		:global([data-icon-index]:hover:not([data-lifted])) + .link-hint {
			display: inline-flex;
		}
	}
	.action {
		display: none;
		z-index: 10;
		place-items: center;
		cursor: pointer;
		border-width: 1px;
		border-radius: 100%;
	}
	.editable.editing .action,
	.editable:has(:focus-visible) .action {
		display: grid;
	}
	@media (hover: hover) {
		.editable:hover .action {
			display: grid;
		}
	}
	@media (hover: none) {
		.editable.selected .action {
			display: grid;
		}
		.remove {
			width: 1.5rem;
			height: 1.5rem;
		}
	}
</style>
