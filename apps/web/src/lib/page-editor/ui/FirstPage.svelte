<script lang="ts">
	import { count } from '#lib/product.ts';
	import { onDestroy, type Snippet } from 'svelte';
	import { Button, Checkbox, Label } from '@atmo-dev/kit';
	import { page } from '$app/state';
	import Home from '#lib/home/Home.svelte';
	import { starter } from '#lib/home/iterations/starter.ts';
	import { release, revive } from '#lib/home/iterations/revive.ts';
	import type { LayoutId } from '#lib/home/iterations/SwitcherLayouts.ts';
	import type { Choice } from '../design/catalog.ts';
	import { profileLinks } from '../starter.ts';
	import type { Trial } from '../guest.ts';

	let {
		gift,
		account,
		onredo,
		trial,
		opening,
		problem,
		onimport,
		handle,
		name,
		description,
		avatar,
		onpick
	}: {
		gift: boolean;
		account?: Snippet;
		onredo?: () => void;
		trial: boolean;
		opening: boolean;
		problem: string;
		onimport: () => void;
		handle?: string;
		name?: string;
		description?: string;
		avatar?: string;
		onpick: (copy: Trial, links: string[]) => boolean;
	} = $props();
	let fresh = $state(false);
	let include = $state(false);
	const links = $derived(profileLinks(handle, description));
	const profile = $derived(handle ? { name: name || handle, description, avatar } : undefined);
	const acceptsLinks = (id: LayoutId) => id === 'grid' || id === 'links';
	let active = true;
	onDestroy(() => (active = false));
	async function pick(layout: LayoutId, choice: Choice) {
		const copy = await starter(layout, choice, location.origin);
		if (!active) return;
		if (profile) {
			copy.doc.site.value.name = profile.name;
			copy.doc.site.value.description = profile.description ?? '';
			delete copy.doc.site.value.icon;
			copy.siteFiles = undefined;
		}
		revive(copy.doc, copy.images);
		let adopted = false;
		try {
			adopted = onpick(copy, include && acceptsLinks(layout) ? links : []);
			if (adopted) count(layout === 'blank' ? 'start_blank' : 'start_template');
			if (!adopted) throw Error('This page changed while opening a starter.');
		} finally {
			if (!adopted) release(copy.doc);
		}
		scrollTo({ top: 0, behavior: 'instant' });
	}
</script>

<div data-atmo-first-page data-ready="true">
	{#if trial && !fresh}
		<div class="fixed inset-0 grid place-items-center p-5">
			{#if account}<div class="absolute top-3 right-3">{@render account()}</div>{/if}
			<div class="grid max-w-sm gap-4 text-center">
				<h1 class="font-hand text-3xl font-bold">Pick up where you left off?</h1>
				<p class="text-base-600 dark:text-base-400 text-sm">
					Review this browser’s draft as {handle} before publishing.
				</p>
				{#if problem}<p role="alert" class="text-sm">{problem}</p>{/if}
				<Button loading={opening} onclick={onimport}>Use this draft</Button>
				<Button variant="ghost" disabled={opening} onclick={() => (fresh = true)}>
					Start fresh instead
				</Button>
			</div>
		</div>
	{:else if !gift || !page.url.hash.startsWith('#layout=')}
		<Home onpick={pick} {profile}>
			{#snippet actions(layout)}
				<div class="flex items-center gap-2">
					{#if handle && links.length && acceptsLinks(layout)}
						<Label class="bg-base-50 rounded-full px-3 py-2">
							<Checkbox
								checked={include}
								onchange={(e) => (include = e.currentTarget.checked)}
							/>Add my profile links
						</Label>
					{/if}
					{#if onredo}<Button variant="secondary" size="sm" onclick={onredo}>Redo</Button>{/if}
					{#if account}{@render account()}{/if}
				</div>
			{/snippet}
		</Home>
	{/if}
</div>
