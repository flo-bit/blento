<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Input } from '@atmo-dev/kit';
	import {
		recent,
		load,
		replace,
		updateReading,
		channel,
		type Identity,
		type Snapshot
	} from './storage.ts';
	import { prepare } from './document.ts';
	let accounts = $state.raw<Identity[]>([]);
	let opened = $state.raw<Identity[]>([]);
	let active = $state.raw<Identity>();
	let candidate = $state.raw<Snapshot>();
	let actor = $state('');
	let panel = $state(true);
	let viewing = $state(false);
	let pending = $state(false);
	let saving = $state(false);
	let problem = $state('');
	let updated = $state(false);
	let controller: AbortController | undefined;
	// Keep editor frames mounted across switches, including Undo stacks and pending media.
	const key = 'atmo-simulation:last';
	const current = $derived(accounts.find((a) => a.did === candidate?.did));
	const label = ({ did, handle }: Pick<Identity, 'did' | 'handle'>) =>
		handle === 'handle.invalid' ? did : `@${handle}`;
	function cancel() {
		controller?.abort();
		controller = undefined;
		pending = false;
		candidate = undefined;
		updated = false;
		problem = '';
	}
	function select(entry: Identity) {
		cancel();
		active = opened.find((a) => a.generation === entry.generation) ?? entry;
		viewing = false;
		panel = false;
		actor = '';
		if (!opened.includes(active)) opened = [...opened, entry];
		window.sessionStorage.setItem(key, entry.generation);
	}
	async function refresh() {
		accounts = (await recent()).sort((a, b) => b.created - a.created);
		opened = opened.filter((a) => accounts.some((b) => a.generation === b.generation));
		if (active && !opened.includes(active)) {
			active = undefined;
			panel = true;
			viewing = false;
		}
	}
	onMount(() => {
		void refresh()
			.then(() => {
				const last = accounts.find((a) => a.generation === window.sessionStorage.getItem(key));
				if (last) select(last);
			})
			.catch(() => (problem = 'Local storage unavailable.'));
		channel.onmessage = () => {
			cancel();
			void refresh();
		};
	});
	async function lookup(value: string) {
		cancel();
		const request = new AbortController();
		controller = request;
		pending = true;
		try {
			const res = await fetch('/snapshot', {
				method: 'POST',
				headers: {
					'x-simulation': 'snapshot',
					'x-actor': value.trim().toLowerCase().replace(/^@/, '')
				},
				credentials: 'omit',
				redirect: 'error',
				signal: request.signal
			});
			if (!res.ok)
				throw Error(
					res.status === 429
						? 'Another load is running. Try again.'
						: res.status === 400
							? 'Enter a valid public handle.'
							: 'Could not resolve this account or read its public repository.'
				);
			const result = await res.json();
			if (controller === request) candidate = result;
		} catch (error) {
			if (controller === request) problem = String(error).replace(/^Error: /, '');
		} finally {
			if (controller === request) pending = false;
		}
	}
	async function refreshReading() {
		if (!current || !candidate) return;
		saving = true;
		try {
			await updateReading(current, candidate);
			updated = true;
		} catch {
			problem = 'Could not update reading data. Reopen Simulation.';
		} finally {
			saving = false;
		}
	}
	async function save(previous?: Identity, mode?: Identity['mode'], data?: Snapshot) {
		if (
			previous &&
			!confirm(
				`${!mode ? 'Forget' : data ? 'Replace' : 'Reset'} ${label(previous)} (${previous.did})? Its local draft and simulated publication will be deleted.`
			)
		)
			return;
		saving = true;
		problem = '';
		try {
			cancel();
			if (previous && !data && mode) data = await load(previous.generation);
			if (mode && !data) throw Error('Missing local snapshot.');
			if (data && mode) {
				await prepare(data, mode);
				const entry = {
					did: data.did,
					handle: data.handle,
					generation: crypto.randomUUID(),
					mode,
					created: Date.now()
				};
				await replace(previous, entry, data);
				await refresh();
				select(entry);
			} else {
				await replace(previous);
				cancel();
				await refresh();
			}
		} catch (error) {
			problem = String(error).replace(/^Error: /, '');
		} finally {
			saving = false;
		}
	}
	function message(event: MessageEvent) {
		if (
			event.origin === location.origin &&
			event.data === 'view' &&
			event.source === document.querySelector<HTMLIFrameElement>('iframe.current')?.contentWindow
		)
			viewing = true;
	}
	const path = (a: Identity) => `/frame/${a.did}/${a.generation}`;
</script>

<svelte:window onmessage={message} />
<div class="shell atmo bg-base-50 dark:bg-base-900">
	<header>
		<button
			disabled={saving || !active}
			onclick={() => {
				cancel();
				panel = !panel;
			}}
		>
			<strong>Simulation · Local only</strong>{#if active}<span title={active.did}>
					{label(active)} ▾
				</span>{/if}
		</button>
		{#if active}<button
				onclick={() => {
					viewing = !viewing;
					panel = false;
					cancel();
				}}
				disabled={saving}
			>
				{viewing ? 'Edit' : 'View site'}
			</button>{/if}
	</header>
	{#each opened as entry (entry.generation)}
		<iframe
			title="Local editor"
			class:current={entry === active}
			hidden={entry !== active || viewing}
			inert={panel || viewing || entry !== active}
			sandbox="allow-scripts allow-same-origin allow-modals"
			src={path(entry) + '/edit'}
		></iframe>
	{/each}
	{#if active && viewing}<iframe
			title="Local publication"
			inert={panel}
			sandbox="allow-scripts allow-same-origin"
			src={path(active) + '/view'}
		></iframe>{/if}
	{#if panel}
		<section>
			<div>
				<form
					onsubmit={(e) => {
						e.preventDefault();
						void lookup(actor);
					}}
				>
					<Input
						placeholder="Public handle or DID"
						aria-label="Public handle or DID"
						bind:value={actor}
						disabled={saving}
						oninput={() => cancel()}
					/>
					<Button type="submit" disabled={saving || pending || !actor.trim()}>Load</Button>
				</form>
				<p>
					Loads public Atmosphere data. Edits and publishing stay in this browser. No sign-in, live
					embeds or external links. Some feeds and images may be unavailable.
				</p>
				{#if pending}<p role="status">Loading public data…</p>{/if}
				{#if problem}<p role="alert">{problem}</p>{/if}
				{#if candidate}
					<article>
						<strong>{candidate.profile.displayName ?? ''} {label(candidate)}</strong><small>
							{candidate.did}
						</small>
						{#if candidate.profile.website}<small>{candidate.profile.website}</small>{/if}
						{#if candidate.handle !== 'handle.invalid' && accounts.some((a) => a.handle === candidate?.handle && a.did !== candidate?.did)}<p>
								This handle now resolves to a different DID. The earlier account stays separate.
							</p>{/if}
						<p>
							Website: {candidate.website} · Blento: {candidate.legacy} · {candidate.collections
								.length} collections
						</p>
						{#each candidate.warnings as warning (warning)}<small>{warning}</small>{/each}
						<div class="actions">
							{#if current}<Button disabled={saving} onclick={() => select(current)}>
									Resume local
								</Button>
								<Button variant="secondary" disabled={saving || updated} onclick={refreshReading}>
									Update reading data
								</Button>
								{#if updated}<p role="status">
										Draft kept. Reload this tab to see updated reading data.
									</p>{/if}
							{/if}
							{#each ['Website', 'Blento', 'Blank'] as mode (mode)}
								{#if mode === 'Blank' || (mode === 'Website' ? candidate.website : candidate.legacy) === 'present'}
									<Button
										variant="secondary"
										disabled={saving}
										onclick={() => save(current, mode as Identity['mode'], candidate)}
									>
										{mode === 'Blank'
											? 'Start blank'
											: mode === 'Website'
												? 'Open website'
												: 'Import Blento'}
									</Button>
								{/if}
							{/each}
						</div>
					</article>
				{/if}
				{#each accounts as entry (entry.generation)}
					<article>
						<button disabled={saving} onclick={() => select(entry)}>
							<strong>{label(entry)}</strong> · {entry.mode}
						</button>
						<small>{entry.did}</small>
						<div class="actions">
							<button
								disabled={saving}
								onclick={() => {
									actor = entry.did;
									void lookup(entry.did);
								}}
							>
								Reload public data
							</button>
							<button disabled={saving} onclick={() => save(entry, entry.mode)}>
								Reset local changes
							</button>
							<button disabled={saving} onclick={() => save(entry)}>Forget</button>
						</div>
					</article>
				{/each}
			</div>
		</section>
	{/if}
</div>

<style>
	.shell {
		height: 100dvh;
		display: grid;
		grid-template-rows: 38px 1fr;
		position: relative;
		font: 14px/1.5 system-ui;
	}
	header,
	header button,
	form,
	.actions {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	header {
		justify-content: space-between;
		border-bottom: 1px solid #8884;
		padding: 0 12px;
		font-size: 12px;
	}
	header button {
		min-width: 0;
		white-space: nowrap;
	}
	span {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	button:enabled {
		cursor: pointer;
	}
	button:enabled:hover {
		text-decoration: underline;
	}
	iframe {
		width: 100%;
		height: 100%;
		min-height: 0;
		border: none;
		grid-area: 2/1;
	}
	iframe[hidden] {
		display: none;
	}
	section {
		position: absolute;
		inset: 38px 0 0;
		background: inherit;
		overflow: auto;
		padding: clamp(24px, 8vh, 90px) 20px;
	}
	section > div {
		max-width: 480px;
		margin: auto;
	}
	article {
		padding: 16px 0;
		border-top: 1px solid #8884;
		overflow-wrap: anywhere;
	}
	p,
	small {
		opacity: 0.75;
		display: block;
	}
	p {
		margin: 12px 0 20px;
	}
	small {
		font-size: 12px;
	}
	.actions {
		margin-top: 10px;
		flex-wrap: wrap;
		font-size: 13px;
	}
	[role='alert'] {
		opacity: 1;
		font-weight: 600;
	}
</style>
