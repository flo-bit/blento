<script lang="ts">
	import { Button, Input, Label } from '@atmo-dev/kit';
	import {
		canonicalHost,
		customHost,
		disconnectedCanonical,
		DNS_TARGET
	} from '#lib/subdomains/domains.ts';
	import { subdomainUrl } from '#lib/subdomains/host.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { domainRequest, editCanonical } from './domain-client.ts';

	let {
		ed,
		free,
		busy = $bindable(false),
		onregistration
	}: {
		ed: EditorState;
		free?: string;
		busy?: boolean;
		onregistration: (url: string | null) => void;
	} = $props();
	let owner = $derived(ed.did);
	let draft = $derived(canonicalHost(ed.doc.site.value.canonicalUrl));
	let active = $state<string | null>(null);
	let published = $state<string>();
	let remaining = $state<string>();
	let input = $state('');
	let candidate = $derived(customHost(input));
	let step = $state<'loading' | 'summary' | 'input' | 'disconnect' | 'activate'>('loading');
	let message = $state('');
	let error = $state('');
	let retry = $state(0);
	let generation = 0;

	$effect(() => {
		const did = owner;
		void retry;
		const id = ++generation;
		const abort = new AbortController();
		step = 'loading';
		error = message = '';
		void domainRequest(did, { signal: abort.signal })
			.then((result) => {
				if (generation !== id || ed.did !== did) return;
				active = result.active;
				published = result.published;
				remaining = result.remaining;
				step = 'summary';
			})
			.catch(() => {
				if (generation === id) error = 'Couldn’t load your custom domain.';
			});
		return () => {
			generation++;
			abort.abort();
		};
	});

	function update(url: string | null | undefined) {
		if (!editCanonical(ed, url))
			error = 'Couldn’t update your draft. Check the site address before publishing.';
		step = 'summary';
	}

	async function run(action: 'verify' | 'activate' | 'disconnect' | 'cleanup') {
		const domain =
			action === 'verify'
				? candidate
				: action === 'activate'
					? draft
					: action === 'cleanup'
						? remaining
						: active;
		if (!domain || busy) return;
		const id = generation;
		const did = ed.did;
		const before = ed.doc.site.value.canonicalUrl;
		busy = true;
		message = error = '';
		try {
			const result = await domainRequest(did, {
				method: action === 'disconnect' || action === 'cleanup' ? 'DELETE' : 'POST',
				body: { action, domain, previous: active }
			});
			if (generation !== id || ed.did !== did) return;
			if (action === 'cleanup') {
				remaining = undefined;
				return;
			}
			if (action === 'activate') {
				active = domain;
				onregistration(`https://${domain}`);
				remaining = result.remaining;
				message = 'Your HTTPS certificate may take time. Open your site before sharing the link.';
				step = 'summary';
				return;
			}
			if (action === 'disconnect') {
				active = null;
				onregistration(free ? subdomainUrl(free) : null);
			}
			if (before !== ed.doc.site.value.canonicalUrl) {
				step = 'summary';
				error = 'Your draft changed. Check the site address before publishing.';
				return;
			}
			if (action === 'verify') {
				update(`https://${domain}`);
				message = 'DNS verified.';
			} else {
				const url = disconnectedCanonical(before, domain, free);
				update(url);
				message =
					url === undefined ? 'Disconnected.' : 'Disconnected. Publish to update site links.';
			}
		} catch (cause) {
			if (generation === id)
				error = cause instanceof Error ? cause.message : 'Reopen Domains and try again.';
		} finally {
			if (generation === id) busy = false;
		}
	}
</script>

<div class="border-base-200 dark:border-base-700 grid min-w-0 gap-2 border-t pt-3">
	<h3 class="font-medium">Custom domain</h3>
	{#if step === 'loading'}
		{#if error}<Button size="sm" variant="secondary" onclick={() => retry++}>
				Try again
			</Button>{:else}<p role="status">Loading…</p>{/if}
	{:else if step === 'summary'}
		{#if active}
			<p>
				<a class="underline" href={`https://${active}/`} target="_blank" rel="noopener noreferrer">
					{active}
				</a> is connected.
			</p>
		{/if}
		{#if remaining}
			<p>Couldn’t disconnect {remaining}.</p>
			<Button size="sm" variant="secondary" disabled={busy} onclick={() => run('cleanup')}>
				Retry disconnect
			</Button>
		{:else}
			{#if draft && draft !== active}
				{#if draft === published}
					<p>{draft} is published but not connected.</p>
					<Button
						size="sm"
						disabled={busy}
						onclick={() => {
							error = message = '';
							step = 'activate';
						}}
					>
						Connect
					</Button>
				{:else}
					<p>Publish your draft, then return to Domains to connect {draft}.</p>
				{/if}
				<Button
					size="sm"
					variant="ghost"
					disabled={busy}
					onclick={() => {
						error = '';
						message = 'Publish to update site links.';
						update(
							active
								? `https://${active}`
								: disconnectedCanonical(ed.doc.site.value.canonicalUrl, draft!, free)
						);
					}}
				>
					Remove from draft
				</Button>
			{:else if active && draft !== active}
				<Button
					size="sm"
					variant="secondary"
					disabled={busy}
					onclick={() => {
						message = 'Publish to update site links.';
						update(`https://${active}`);
					}}
				>
					Use in draft
				</Button>
			{/if}
			<div class="flex flex-wrap gap-2">
				<Button
					size="sm"
					variant="secondary"
					disabled={busy}
					onclick={() => {
						input = '';
						error = message = '';
						step = 'input';
					}}
				>
					{active || draft ? 'Change' : 'Add domain'}
				</Button>
				{#if active}<Button
						size="sm"
						variant="ghost"
						disabled={busy}
						onclick={() => {
							error = message = '';
							step = 'disconnect';
						}}
					>
						Disconnect
					</Button>{/if}
			</div>
		{/if}
	{:else}
		{#if step === 'input'}
			<Label for="custom-domain">Domain name</Label>
			<Input
				id="custom-domain"
				placeholder="www.example.com"
				autocomplete="off"
				autocapitalize="off"
				bind:value={input}
				oninput={() => (error = '')}
				disabled={busy}
			/>
			<p>In your domain’s DNS settings, add a CNAME record:</p>
			<div>
				<p>Name: <code>{candidate ?? 'www.example.com'}</code></p>
				<p>Target: <code>{DNS_TARGET}</code></p>
			</div>
			<p>
				Some providers need just <code>www</code> for <code>www.example.com</code>. On Cloudflare,
				choose DNS only.
			</p>
			<p>
				Save the record, then verify. DNS changes can take time. Verification only updates your
				draft.
			</p>
			{#if input && !candidate}<p>
					Enter a custom domain without a path or port.
				</p>{:else if candidate && candidate === active}<p>Already connected.</p>{/if}
		{:else if step === 'disconnect'}
			<p>
				Disconnect {active}? Remove its DNS record at your provider too. Publish separately to
				update links.
			</p>
		{:else}
			<p>
				Connect {draft} now? {active
					? `This disconnects ${active}. HTTPS may not work right away. Remove the old DNS record only after the switch succeeds.`
					: ''}
			</p>
		{/if}
		<div class="flex flex-wrap justify-end gap-2">
			<Button
				size="sm"
				variant="ghost"
				disabled={busy}
				onclick={() => {
					step = 'summary';
					error = '';
				}}
			>
				Cancel
			</Button>
			{#if step === 'input'}<Button
					size="sm"
					loading={busy}
					disabled={busy || !candidate || candidate === active}
					onclick={() => run('verify')}
				>
					{busy ? 'Checking DNS…' : 'Verify and use in draft'}
				</Button>
			{:else if step === 'activate'}<Button
					size="sm"
					loading={busy}
					disabled={busy || !draft || draft !== published}
					onclick={() => run('activate')}
				>
					Connect
				</Button>
			{:else}<Button size="sm" loading={busy} disabled={busy} onclick={() => run('disconnect')}>
					Disconnect
				</Button>{/if}
		</div>
	{/if}
	{#if error}<p role="alert">{error}</p>{:else if message}<p role="status">{message}</p>{/if}
</div>
