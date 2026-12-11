<script lang="ts">
	import { untrack } from 'svelte';
	import { Button, Input, Modal, Label } from '@atmo-dev/kit';
	import { MAX_LENGTH, PROBLEM_TEXT, nameProblem, suggestName } from '#lib/subdomains/rules.ts';
	import { subdomainRoot, subdomainUrl } from '#lib/subdomains/host.ts';
	import { nextSiteUrl } from '#lib/website/settings/subdomain-url.ts';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		handle,
		open = $bindable(false),
		offer
	}: { ed: EditorState; handle: string; open?: boolean; offer: boolean } = $props();
	const root = subdomainRoot();
	let current = $state<string>();
	let loaded = $state(false);
	let busy = $state(false);
	let name = $state('');
	let problem = $derived(name ? nameProblem(name) : undefined);
	let available = $state('');
	let error = $state('');
	let checked = $state(false);
	let offered = false;
	async function load() {
		error = '';
		try {
			const response = await fetch('/api/subdomain');
			if (!response.ok) throw new Error();
			current = (await response.json()).name;
			name = current ?? suggestName(handle);
			loaded = true;
		} catch {
			error = 'Couldn’t load your address.';
		}
	}
	$effect(() => {
		if ((offer || open) && !loaded) untrack(() => void load());
	});
	$effect(() => {
		if (offer && loaded && !current && !offered) {
			offered = true;
			open = true;
		}
	});
	$effect(() => {
		if (!open || !loaded || current) return;
		const value = name;
		error = '';
		available = '';
		checked = false;
		if (!value || problem) return;
		const abort = new AbortController();
		const timer = setTimeout(async () => {
			try {
				const response = await fetch(`/api/subdomain?name=${encodeURIComponent(value)}`, {
					signal: abort.signal
				});
				if (!response.ok) throw new Error();
				const result = await response.json();
				if (abort.signal.aborted) return;
				if (result.available) available = value;
				else error = result.error || 'That address isn’t available.';
			} catch {
				if (!abort.signal.aborted) error = 'Couldn’t check that address. Try again.';
			} finally {
				if (!abort.signal.aborted) checked = true;
			}
		}, 300);
		return () => {
			clearTimeout(timer);
			abort.abort();
		};
	});
	async function claim() {
		if (!loaded || current || busy || !name || name !== available) return;
		busy = true;
		try {
			const response = await fetch('/api/subdomain', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ name, firstFor: ed.did })
			});
			const result = await response.json();
			if (!response.ok) {
				error = result.error || 'That address isn’t available.';
				if (response.status === 409) available = '';
				return;
			}
			current = result.name;
			const url = nextSiteUrl({
				current: ed.doc.site.value.canonicalUrl as string | undefined,
				claimed: subdomainUrl(name),
				fallback: undefined,
				ownHosts: [location.hostname, 'blento.app'],
				root
			});
			if (url)
				ed.edit((draft) => {
					draft.site.value.canonicalUrl = url;
				});
			open = false;
			ed.say(`${name}.${root} is yours.`);
		} catch {
			error = 'Couldn’t claim that address. Try again.';
		} finally {
			busy = false;
		}
	}
</script>

<Modal
	bind:open={
		() => open,
		(value) => {
			if (!busy) open = value;
		}
	}
	title={current ? 'Your page address' : 'Choose your page address'}
	description={current
		? undefined
		: 'Claim a free address now, or choose one later in Site. Your account handle stays the same.'}
>
	{#if !loaded}<p role="status">{error || 'Loading…'}</p>
		{#if error}<Button size="sm" variant="secondary" onclick={load}>
				Try again
			</Button>{/if}{:else if current}<p class="font-medium">
			{current}.{root}
		</p>
	{:else}
		<form
			class="grid gap-3"
			onsubmit={(event) => {
				event.preventDefault();
				void claim();
			}}
		>
			<Label for="site-address">Page handle</Label>
			<div class="flex items-center gap-2">
				<Input
					id="site-address"
					autocomplete="off"
					autocapitalize="off"
					maxlength={MAX_LENGTH}
					data-autofocus
					value={name}
					disabled={busy}
					oninput={(event) => (name = event.currentTarget.value.toLowerCase().trim())}
				/><span class="text-sm font-medium">.{root}</span>
			</div>
			<p class="text-base-600 dark:text-base-400 min-h-5 text-sm" role="status">
				{problem
					? PROBLEM_TEXT[problem]
					: error || (!name ? '' : !checked ? 'Checking…' : available === name ? 'Available' : '')}
			</p>
			<div class="flex justify-end gap-2">
				<Button variant="ghost" type="button" disabled={busy} onclick={() => (open = false)}>
					Not now
				</Button><Button
					type="submit"
					loading={busy}
					disabled={!name || available !== name || busy}
				>
					Claim address
				</Button>
			</div>
		</form>
	{/if}
</Modal>
