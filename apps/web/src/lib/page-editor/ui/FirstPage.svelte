<script lang="ts">
	import { count } from '#lib/product.ts';
	import { onDestroy, onMount, type Snippet } from 'svelte';
	import { Button } from '@atmo-dev/kit';
	import { useTemplates } from '#lib/home/iterations/personal.svelte.ts';
	import { page } from '$app/state';
	import Home from '#lib/home/Home.svelte';
	import { starter } from '#lib/home/iterations/starter.ts';
	import { release, revive } from '#lib/home/iterations/revive.ts';
	import type { LayoutId } from '#lib/home/iterations/SwitcherLayouts.ts';
	import type { Choice } from '../design/catalog.ts';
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
		takeIntent,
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
		takeIntent: () => { did: string; layout: LayoutId; choice: Choice } | undefined;
		onpick: (copy: Trial) => Promise<boolean>;
	} = $props();
	let fresh = $state(false);
	const templates = useTemplates();
	let busy = $state(false);
	onMount(() => {
		const intent = takeIntent();
		if (intent && !trial && templates?.current?.did === intent.did)
			void pick(intent.layout, intent.choice).catch(() => {});
	});
	let active = true;
	onDestroy(() => (active = false));
	async function pick(layout: LayoutId, choice: Choice) {
		if (busy) return;
		busy = true;
		try {
			const personal = await templates?.prepare(layout);
			const copy = await starter(layout, choice, location.origin, undefined, personal);
			if (!active || personal?.did !== templates?.current?.did) return;
			revive(copy.doc, copy.images);
			let adopted = false;
			try {
				adopted = await onpick(copy);
				if (adopted) count(layout === 'blank' ? 'start_blank' : 'start_template');
				if (!adopted) throw Error('This page changed while opening a starter.');
			} finally {
				if (!adopted) release(copy.doc);
			}
			scrollTo({ top: 0, behavior: 'instant' });
		} finally {
			busy = false;
		}
	}
</script>

<div data-atmo-first-page data-ready="true" inert={busy}>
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
		<Home onpick={pick}>
			{#snippet actions()}
				<div class="flex items-center gap-2">
					{#if onredo}<Button variant="secondary" size="sm" onclick={onredo}>Redo</Button>{/if}
					{#if account}{@render account()}{/if}
				</div>
			{/snippet}
		</Home>
	{/if}
</div>
