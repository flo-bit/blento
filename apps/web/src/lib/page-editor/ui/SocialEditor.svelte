<script lang="ts">
	import { iconOrder } from './icon-order.ts';
	import { Button, Icon, IconButton, Input } from '@atmo-dev/kit';
	import { Image, Undo2, Plus, X } from '@sketchyicons/svelte';
	import { toUri, type PageNode } from '@atmo-dev/kit/page';
	import { compressImage } from '#lib/atproto/image-helper.ts';
	import SocialIcons from '../../page/cards/bigsocial/SocialIcons.svelte';
	import { readSocial, type SocialGroup } from '../../page/social.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { platformFor } from '../social.ts';
	import Sheet from './Sheet.svelte';

	let {
		ed,
		node,
		group,
		row
	}: { ed: EditorState; node: PageNode; group: SocialGroup; row: boolean } = $props();
	// Keep the popover local to this row. The card's own dots control the group.
	let anchor = $state<HTMLButtonElement | null>(null);
	let index = $state(-1);
	let adding = $derived(index === -1);
	let link = $derived(group.links[index]);
	let address = $state('');
	let file = $state<HTMLInputElement>();
	let loading = $state(false);
	let error = $state('');
	let selected = $derived(ed.selected === node.id);
	let open = $derived(!!anchor && selected && !ed.settingsOpen);
	let width = $state(0);
	// Reserve no space for editing controls. On a tight line, tuck the plus
	// onto the last icon instead of shifting the link under the pointer.
	// Icons are at most 52px (44px in a List), with 8px gaps.
	let free = $derived(width - group.links.length * (row ? 52 : 60) + 8);
	let space = $derived(
		group.align === 'center' ? free / 2 : group.align === 'start' ? free - (row ? 0 : 40) : 0
	);
	let spare = $derived(space >= 38);

	function close() {
		anchor = null;
		loading = false;
		error = '';
	}
	function pick(i: number, button: HTMLButtonElement) {
		if (anchor === button && open) return close();
		close();
		ed.select(node.id);
		index = i;
		address = group.links[i]?.href ?? '';
		anchor = button;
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
		const href = toUri(address);
		if (!href) {
			error = 'Enter a valid address.';
			return false;
		}
		if (link?.href === href) return true;
		const next = readSocial(node);
		next.links[adding ? next.links.length : index] = { ...link, href, platform: platformFor(href) };
		error = ed.saveSocial(next, node) ?? '';
		return !error;
	}
	function move(from: number, to: number) {
		if (loading) return;
		close();
		const next = readSocial(node);
		const [current] = next.links.splice(from, 1);
		next.links.splice(to, 0, current);
		const message = ed.saveSocial(next, node);
		if (message) ed.say(message);
		else ed.select(node.id);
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
		{#snippet actions(i, title)}
			<button
				type="button"
				class={[
					'action remove border-base-300 bg-base-50 text-base-800 dark:border-base-700 dark:bg-base-900 dark:text-base-100 absolute -left-1.5 size-5 shadow-sm hover:text-red-500',
					row ? '-bottom-1.5' : '-top-1.5'
				]}
				aria-label="Remove icon {i + 1}: {title}"
				onclick={(event) => {
					event.stopPropagation();
					remove(i);
				}}
			>
				<Icon img={X} size={12} />
			</button>
			{#if i === group.links.length - 1}
				<button
					type="button"
					aria-label="Add another link"
					aria-expanded={open && adding}
					aria-haspopup="dialog"
					class={[
						'action absolute',
						spare
							? 'text-base-500 hover:bg-base-500/10 hover:text-accent-600 dark:text-base-400 dark:hover:text-accent-300 top-1/2 left-full -translate-y-1/2 border-dashed border-current'
							: 'border-base-300 bg-base-50 text-base-800 dark:text-base-100 dark:bg-base-900 dark:border-base-700 hover:text-accent-500 -right-1.5 size-6 shadow-sm',
						spare
							? space >= 52
								? 'ml-2 size-10'
								: 'ml-1 size-7'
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
		title={adding ? 'Add a social link' : 'Edit social link'}
		bind:open={
			() => open,
			(value) => {
				if (!value) close();
			}
		}
	>
		<form
			class="grid gap-2"
			onsubmit={(event) => {
				event.preventDefault();
				if (apply()) close();
			}}
		>
			<div class="flex items-center gap-1">
				<Input
					data-autofocus
					inputmode="url"
					class="min-w-0 flex-1 text-sm"
					autocomplete="off"
					autocapitalize="off"
					aria-label="URL"
					placeholder="Paste a link"
					bind:value={address}
					oninput={() => (error = '')}
					onchange={() => {
						if (!adding) apply();
					}}
				/>
				{#if adding}<Button type="submit" size="sm">Add link</Button>{/if}
			</div>
			{#if error}<p role="alert" class="text-sm text-red-600 dark:text-red-400">{error}</p>{/if}
			{#if link}
				<input
					hidden
					type="file"
					aria-label="Custom icon file"
					accept="image/png,image/jpeg,image/gif,image/webp"
					bind:this={file}
					onchange={(event) => void upload(event.currentTarget.files?.[0])}
				/>
				<div class="flex items-center gap-1">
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
