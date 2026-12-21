<script lang="ts">
	import { Button, Input, Modal, Label } from '@atmo-dev/kit';
	import { MAX_LENGTH, PROBLEM_TEXT, nameProblem, suggestName } from '#lib/subdomains/rules.ts';
	import { subdomainRoot, subdomainUrl } from '#lib/subdomains/host.ts';
	import { freeCanonical } from '#lib/subdomains/domains.ts';
	import { domainRequest, editCanonical } from './domain-client.ts';
	import CustomDomain from './CustomDomain.svelte';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		handle,
		open = $bindable(false),
		choosing,
		onregistration
	}: {
		ed: EditorState;
		handle: string;
		open?: boolean;
		choosing: boolean;
		onregistration: (url: string | null, free: boolean) => void;
	} = $props();
	const root = subdomainRoot();
	let owner = $derived(ed.did);
	let current = $state<string>();
	let loaded = $state(false);
	let busy = $state(false);
	let name = $state('');
	let problem = $derived(name ? nameProblem(name) : undefined);
	let available = $state('');
	let error = $state('');
	let checking = $state(false);
	let checkFailed = $state(false);
	let recheck = $state(0);
	let mode = $state<'overview' | 'name' | 'release' | 'rename'>('overview');
	let draftUrl = $derived(freeCanonical(ed.doc.site.value.canonicalUrl, current));
	let generation = 0;
	let retry = $state(0);

	$effect(() => {
		const did = owner;
		if (!open) return;
		const prompt = choosing;
		void retry;
		const id = ++generation;
		const abort = new AbortController();
		busy = false;
		error = '';
		mode = 'overview';
		loaded = false;
		void domainRequest(did, { free: true, signal: abort.signal })
			.then((result) => {
				if (id !== generation || ed.did !== did) return;
				current = result.name;
				onregistration(current ? subdomainUrl(current) : null, true);
				if (prompt && !current) mode = 'name';
				name = current ?? suggestName(handle);
				loaded = true;
			})
			.catch(() => {
				if (!abort.signal.aborted)
					error = 'Couldn’t load your address. Check your account and try again.';
			});
		return () => {
			generation++;
			abort.abort();
		};
	});

	$effect(() => {
		if (!open || !loaded || mode !== 'name') return;
		void recheck;
		checkFailed = false;
		const value = name;
		const did = owner;
		error = available = '';
		checking = false;
		if (!value || value === current || problem) return;
		checking = true;
		const abort = new AbortController();
		const timer = setTimeout(async () => {
			try {
				const result = await domainRequest(did, { free: true, name: value, signal: abort.signal });
				if (abort.signal.aborted) return;
				if (result.available) available = value;
				else error = result.error || 'That address isn’t available.';
			} catch {
				if (!abort.signal.aborted) {
					checkFailed = true;
					error = 'Couldn’t check that address.';
				}
			} finally {
				if (!abort.signal.aborted) checking = false;
			}
		}, 300);
		return () => {
			clearTimeout(timer);
			abort.abort();
		};
	});

	async function save() {
		const release = mode === 'release';
		if (!loaded || busy || (release ? !current : !name || available !== name)) return;
		if (mode === 'name' && current) {
			mode = 'rename';
			return;
		}
		const id = generation;
		const did = ed.did;
		busy = true;
		error = '';
		try {
			const result = await domainRequest(did, {
				free: true,
				previous: current ?? '-',
				method: release ? 'DELETE' : 'POST',
				body: release ? undefined : { name }
			});
			if (generation !== id || ed.did !== did || !open) return;
			if (!release && result.name !== name)
				throw new Error('Couldn’t confirm this address. Reopen Domains to check.');
			current = result.name;
			onregistration(current ? subdomainUrl(current) : null, true);
			const url = freeCanonical(ed.doc.site.value.canonicalUrl, current);
			if (!editCanonical(ed, url)) {
				mode = 'overview';
				error = 'Registration changed, but the draft address didn’t update.';
				return;
			}
			open = false;
			if (!choosing)
				ed.say(
					(release ? 'Address released.' : `${current}.${root} is yours.`) +
						(url === undefined ? '' : ' Publish to update site links.')
				);
		} catch (cause) {
			if (generation === id)
				error = cause instanceof Error ? cause.message : 'Reopen Domains to check the address.';
		} finally {
			if (generation === id) busy = false;
		}
	}
</script>

<Modal
	dismissible={!busy}
	bind:open={
		() => open,
		(value) => {
			if (!busy) open = value;
		}
	}
	title={mode === 'name' && !current ? 'Choose your page address' : 'Domains'}
>
	<div class="grid min-w-0 gap-3 text-sm [overflow-wrap:anywhere]">
		{#if !loaded}
			{#if error}<Button size="sm" variant="secondary" onclick={() => retry++}>
					Try again
				</Button>{:else}<p role="status">Loading…</p>{/if}
		{:else if mode === 'overview'}
			<div class="grid min-w-0 gap-2">
				<h3 class="font-medium">Free address</h3>
				{#if current}<p>{current}.{root}</p>{/if}
				<div class="flex flex-wrap gap-2">
					<Button
						size="sm"
						variant="secondary"
						disabled={busy}
						onclick={() => {
							name = current ?? suggestName(handle);
							mode = 'name';
						}}
					>
						{current ? 'Change' : 'Choose address'}
					</Button>
					{#if draftUrl !== undefined && (current || String(ed.doc.site.value.canonicalUrl).endsWith(`.${root}`))}
						<Button
							size="sm"
							variant="ghost"
							disabled={busy}
							onclick={() => {
								if (editCanonical(ed, draftUrl)) {
									error = '';
									open = false;
									ed.say('Publish to update site links.');
								}
							}}
						>
							{current ? 'Use in draft' : 'Clear old draft address'}
						</Button>
					{/if}
					{#if current}<Button
							size="sm"
							variant="ghost"
							disabled={busy}
							onclick={() => {
								error = '';
								mode = 'release';
							}}
						>
							Release
						</Button>{/if}
				</div>
			</div>
			{#if open}<CustomDomain
					{ed}
					free={current}
					bind:busy
					onregistration={(url) => onregistration(url, false)}
				/>{/if}
		{:else if mode === 'name'}
			<form
				class="grid min-w-0 gap-3"
				onsubmit={(event) => {
					event.preventDefault();
					void save();
				}}
			>
				{#if !current}<p>
						Claim a free address now or choose one later in Domains. Your account handle stays the
						same.
					</p>{/if}
				<Label for="site-address">Page handle</Label>
				<div class="flex min-w-0 items-center gap-2">
					<div class="min-w-0 flex-1">
						<Input
							id="site-address"
							autocomplete="off"
							autocapitalize="off"
							maxlength={MAX_LENGTH}
							data-autofocus
							value={name}
							disabled={busy}
							oninput={(event) => (name = event.currentTarget.value.toLowerCase().trim())}
						/>
					</div>
					<span class="font-medium">.{root}</span>
				</div>
				<p class="text-base-600 dark:text-base-400 min-h-5" role="status">
					{problem
						? PROBLEM_TEXT[problem]
						: checking
							? 'Checking…'
							: !error && name && name === available
								? 'Available'
								: ''}
				</p>
				<div class="flex flex-wrap justify-end gap-2">
					<Button
						variant="ghost"
						type="button"
						disabled={busy}
						onclick={() => {
							error = '';
							if (current) mode = 'overview';
							else open = false;
						}}
					>
						{current ? 'Cancel' : 'Not now'}
					</Button>
					{#if checkFailed}
						<Button type="button" onclick={() => recheck++}>Try again</Button>
					{:else}
						<Button type="submit" loading={busy} disabled={!name || available !== name || busy}>
							{current ? 'Next' : 'Claim address'}
						</Button>
					{/if}
				</div>
			</form>
		{:else}
			<p>
				{mode === 'release'
					? `Release ${current}.${root}?`
					: `Change ${current}.${root} to ${name}.${root}?`} The old address stops working now. It’s reserved
				for you for 30 days.
			</p>
			<p>Publish separately to update site links.</p>
			<div class="flex flex-wrap justify-end gap-2">
				<Button
					variant="ghost"
					disabled={busy}
					onclick={() => {
						error = '';
						mode = 'overview';
					}}
				>
					Cancel
				</Button>
				<Button loading={busy} disabled={busy} onclick={save}>
					{mode === 'release' ? 'Release' : 'Change address'}
				</Button>
			</div>
		{/if}
		{#if error}<p role="alert">{error}</p>{/if}
	</div>
</Modal>
