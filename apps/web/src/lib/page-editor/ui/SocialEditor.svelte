<script lang="ts">
	import { tick } from 'svelte';
	import { Icon, IconButton, Input } from '@atmo-dev/kit';
	import {
		ArrowLeft,
		ArrowRight,
		Image,
		Plus,
		Trash2,
		Undo2,
		Check,
		X
	} from '@sketchyicons/svelte';
	import { toUri, type PageNode } from '@atmo-dev/kit/page';
	import { compressImage } from '#lib/atproto/image-helper.ts';
	import { readSocial, type SocialGroup } from '../../page/social.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { platformFor } from '../social.ts';
	import Position from './Position.svelte';
	let { ed, node, grid }: { ed: EditorState; node: PageNode; grid: boolean } = $props();
	let group = $derived(readSocial(node));
	let index = $derived(Math.min(ed.socialIndex, group.links.length - 1));
	let link = $derived(group.links[index]);
	let custom = $derived(
		!!link &&
			(!!link.image ||
				ed.pageTasks.some(
					(t) => t.node === link.id && t.kind === 'uploadImage' && t.field === 'content.icon'
				))
	);
	let root = $state<HTMLDivElement>();
	let file = $state<HTMLInputElement>();
	let loading = $state(false);
	let error = $state('');
	function save(next: SocialGroup, active = index, change?: { index: number; image: Blob | null }) {
		error = ed.saveSocial(next, node, change) ?? '';
		if (!error) ed.socialIndex = active;
	}
	function choose(i: number) {
		ed.socialIndex = i;
		error = '';
		void tick().then(() => root?.querySelector<HTMLInputElement>('input[type=text]')?.focus());
	}
	function apply(value: string) {
		const href = toUri(value);
		if (!href) {
			error = 'Enter a valid address.';
			return;
		}
		if (link?.href === href) {
			error = '';
			return;
		}
		const next = readSocial(node);
		const target = link ? index : next.links.length;
		next.links[target] = { ...link, href, platform: platformFor(href) };
		save(next, target);
	}
	function move(to: number) {
		const next = readSocial(node);
		const [current] = next.links.splice(index, 1);
		next.links.splice(to, 0, current);
		save(next, to);
	}
	function remove() {
		const next = readSocial(node);
		next.links.splice(index, 1);
		save(next, Math.min(index, next.links.length - 1));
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
			at = index,
			page = ed.open;
		loading = true;
		try {
			const { blob } = await compressImage(image, 500_000, 256);
			if (
				ed.open !== page ||
				ed.find(current.id)?.node !== current ||
				ed.selected !== current.id ||
				index !== at
			)
				return;
			save(group, index, { index, image: blob });
		} catch {
			error = 'Could not read that image.';
		} finally {
			loading = false;
		}
	}
</script>

<div bind:this={root} class="grid min-w-0 gap-1">
	<input
		hidden
		type="file"
		aria-label="Custom icon file"
		accept="image/png,image/jpeg,image/gif,image/webp"
		bind:this={file}
		onchange={(event) => void upload(event.currentTarget.files?.[0])}
	/>
	<div class="flex min-w-0 items-center gap-1">
		{#if link}
			<IconButton
				label={custom ? 'Replace icon image' : 'Upload icon image'}
				disabled={loading}
				onclick={() => {
					if (file) {
						file.value = '';
						file.click();
					}
				}}
			>
				<Icon img={Image} size={18} />
			</IconButton>
			{#if custom}<IconButton
					label="Restore automatic icon"
					size="sm"
					onclick={() => save(group, index, { index, image: null })}
				>
					<Icon img={Undo2} size={16} />
				</IconButton>{/if}
		{/if}
		{#key `${index}:${link?.href ?? ''}`}
			<form
				class="flex min-w-0 flex-1 items-center gap-1"
				onsubmit={(event) => {
					event.preventDefault();
					apply(event.currentTarget.querySelector('input')!.value);
				}}
			>
				<Input
					type="text"
					inputmode="url"
					class="h-9 min-w-0 flex-1 text-sm"
					autocomplete="off"
					autocapitalize="off"
					aria-label={link ? `Link ${index + 1}` : 'New link'}
					placeholder="Paste a link"
					value={link?.href ?? ''}
					oninput={() => (error = '')}
					onchange={(event) => {
						if (link) apply(event.currentTarget.value);
					}}
				/>
				{#if !link}<IconButton label="Add link" type="submit">
						<Icon img={Check} size={17} />
					</IconButton><IconButton label="Cancel link" type="button" onclick={() => choose(0)}>
						<Icon img={X} size={16} />
					</IconButton>{/if}
			</form>
		{/key}
		{#if link}<IconButton label="Add another link" onclick={() => choose(-1)}>
				<Icon img={Plus} size={18} />
			</IconButton>{/if}
	</div>
	{#if error}<p role="alert" class="px-2 text-sm text-red-600 dark:text-red-400">{error}</p>{/if}
	{#if link}
		<div class="flex flex-wrap items-center justify-between gap-1">
			<Position
				{grid}
				align={group.align}
				vertical={group.verticalAlign}
				onchange={(align, verticalAlign) => save({ ...group, align, verticalAlign })}
			/>
			{#if group.links.length > 1}<div class="flex items-center">
					<IconButton
						size="sm"
						label="Move icon left"
						disabled={index === 0}
						onclick={() => move(index - 1)}
					>
						<Icon img={ArrowLeft} size={15} />
					</IconButton>
					<IconButton
						size="sm"
						label="Move icon right"
						disabled={index === group.links.length - 1}
						onclick={() => move(index + 1)}
					>
						<Icon img={ArrowRight} size={15} />
					</IconButton>
					<IconButton size="sm" label="Remove icon" onclick={remove}>
						<Icon img={Trash2} size={15} />
					</IconButton>
				</div>{/if}
		</div>
	{/if}
</div>
