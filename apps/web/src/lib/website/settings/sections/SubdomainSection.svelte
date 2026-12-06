<script lang="ts">
	import { Button, Subheading } from '@atmo-dev/kit';
	import Input from '#lib/components/ui/Input.svelte';
	import { user } from '#lib/atproto/index.ts';
	import { MAX_LENGTH, PROBLEM_TEXT, nameProblem, suggestName } from '#lib/subdomains/rules.ts';
	import { subdomainRoot, subdomainUrl } from '#lib/subdomains/host.ts';
	import { untrack } from 'svelte';
	import { settingsOverlayState } from '../SettingsOverlay.svelte';
	import { setHomeUrl } from '../home-url.ts';
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import type { WebsiteData } from '#lib/types.ts';
	import type { Did } from '@atcute/lexicons';

	let { data = $bindable() }: { data: WebsiteData } = $props();
	let handle = $derived(data.handle);

	let current: string | undefined = $state();
	let loaded = $state(false);
	let editing = $state(false);
	let busy = $state(false);
	let name = $state('');
	let error = $state('');
	let taken = $state(false);

	const root = subdomainRoot();
	let problem = $derived(name ? nameProblem(name) : undefined);

	$effect(() => {
		if (settingsOverlayState.visible && settingsOverlayState.activeSection === 'domain') {
			untrack(load);
		}
	});

	async function load() {
		if (!user.did) return;
		try {
			const res = await fetch('/api/subdomain');
			if (!res.ok) throw new Error((await res.json()).error);
			current = (await res.json()).name;
			name = current ?? suggestName(handle);
			editing = !current;
			error = '';
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		}
		loaded = true;
	}

	// Availability as the person types (debounced).
	$effect(() => {
		const value = name;
		taken = false;
		if (!editing || !value || nameProblem(value) || value === current) return;
		const timer = setTimeout(async () => {
			const res = await fetch(`/api/subdomain?name=${encodeURIComponent(value)}`);
			if (res.ok && name === value) taken = !(await res.json()).available;
		}, 300);
		return () => clearTimeout(timer);
	});

	// The page record's url names the page's address, so the claim is visible in the person's own
	// data. A custom domain keeps precedence; only a missing, canonical or subdomain url changes.
	async function recordInRepo(name: string | undefined) {
		const url = data.publication?.url ?? '';
		let host = '';
		try {
			host = new URL(url).hostname;
		} catch {
			// no url yet
		}
		const ours = [new URL(PUBLIC_DOMAIN || 'https://blento.app').hostname, 'blento.app'];
		if (host && !ours.includes(host) && !host.endsWith(`.${root}`)) return;
		const next = name ? subdomainUrl(name) : `${PUBLIC_DOMAIN || 'https://blento.app'}/${handle}`;
		if (next === url) return;
		await setHomeUrl(user.did as Did, next);
		if (data.publication) data.publication.url = next;
	}

	async function send(method: 'POST' | 'DELETE') {
		busy = true;
		error = '';
		try {
			const res = await fetch('/api/subdomain', {
				method,
				headers: { 'Content-Type': 'application/json' },
				body: method === 'POST' ? JSON.stringify({ name }) : undefined
			});
			const body = await res.json();
			if (!res.ok) throw new Error(body.error);
			current = method === 'POST' ? body.name : undefined;
			editing = !current;
			if (!current) name = suggestName(handle);
			await recordInRepo(current);
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		}
		busy = false;
	}
</script>

<Subheading level={3}>Free address</Subheading>

{#if !loaded}
	<p class="text-base-500 mt-3 text-sm">Loading…</p>
{:else if !editing && current}
	<a
		href={subdomainUrl(current)}
		target="_blank"
		rel="noopener"
		class="bg-base-200 dark:bg-base-700 mt-3 block rounded-2xl px-3 py-2 font-mono text-sm"
	>
		{current}.{root}
	</a>
	<div class="mt-4 flex gap-2">
		<Button variant="ghost" disabled={busy} onclick={() => send('DELETE')}>Remove</Button>
		<Button variant="ghost" disabled={busy} onclick={() => (editing = true)}>Change</Button>
	</div>
{:else}
	<div class="mt-3 flex items-center gap-2">
		<Input
			type="text"
			bind:value={name}
			maxlength={MAX_LENGTH}
			autocapitalize="off"
			spellcheck="false"
			aria-label="Subdomain"
			oninput={() => (name = name.toLowerCase())}
		/>
		<span class="text-base-600 dark:text-base-400 shrink-0 font-mono text-sm">.{root}</span>
	</div>
	{#if problem || taken}
		<p class="mt-2 text-sm text-red-500 dark:text-red-400">
			{problem ? PROBLEM_TEXT[problem] : 'Taken.'}
		</p>
	{/if}
	<div class="mt-4 flex gap-2">
		{#if current}
			<Button
				variant="ghost"
				disabled={busy}
				onclick={() => ((editing = false), (name = current!))}
			>
				Cancel
			</Button>
		{/if}
		<Button disabled={busy || !name || !!problem || taken} onclick={() => send('POST')}>
			{current ? 'Change' : 'Claim'}
		</Button>
	</div>
	{#if current}
		<p class="text-base-500 mt-2 text-sm">{current}.{root} stays reserved for you for 30 days.</p>
	{/if}
{/if}

{#if error}
	<p class="mt-2 text-sm text-red-500 dark:text-red-400">{error}</p>
{/if}

<div class="mt-8"></div>
