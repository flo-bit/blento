<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Modal } from '@atmo-dev/kit';
	import { blankDocument } from '@atmo-dev/kit/page-editor/core';
	import Home from '#lib/home/Home.svelte';
	import Guest from '../../src/routes/edit/try/+page.svelte';
	import Edit from '../../src/routes/[[actor=actor]]/(pages)/edit/+page.svelte';
	import Site from '#lib/atmo/view/Site.svelte';
	import { guestData } from '#lib/page-editor/guest.ts';
	import { loadStored } from '#lib/page-editor/reload.ts';
	import { did, handle, editor, reset, signedIn, signIn, site } from './session.ts';
	import { repo, snapshot } from './repo.ts';
	import { published } from './published.ts';

	const path = location.pathname === `/${did}/edit` ? editor : location.pathname;
	let login = $state(false);
	let revision: string | undefined;
	const offerBlento = !!sessionStorage.getItem('sandbox:blento');
	onMount(() => {
		const show = (event: Event) => {
			revision = (event as CustomEvent<string>).detail;
			login = true;
		};
		addEventListener('sandbox-sign-in', show);
		return () => removeEventListener('sandbox-sign-in', show);
	});
	async function load() {
		await snapshot();
		if (offerBlento) repo.seed('app.blento.card', 'example', { cardType: 'text' });
		return loadStored(repo.host(), blankDocument(did, '3lcqwrgw7yy22'));
	}
</script>

<div
	class="sandbox"
	class:top={path === '/'}
	class:editing={path === '/edit/try' || (path === editor && signedIn())}
	class:published={path.startsWith(site) && path !== editor}
>
	Sandbox
	{#if signedIn() && path !== editor && path !== '/'}<a href={editor}>Edit</a>{/if}
	<button type="button" onclick={reset}>Reset</button>
</div>

{#if path === '/edit/try'}
	<Guest />
{:else if path === '/' || (path === editor && !signedIn())}
	<Home />
{:else}
	{#await load() then doc}
		{#if path === editor}
			<Edit
				data={{
					...guestData,
					did,
					handle,
					authDid: did,
					customDomain: undefined,
					profile: { did, handle },
					v3: { doc, views: {}, base: site, write: true, offerBlento }
				}}
			/>
		{:else}
			{@const shown = published(doc, path.replace(/\/as-[a-z0-9-]+\.atmo\.example$/, ''))}
			{#if shown}<Site {...shown} />{:else}<p class="p-8 text-center">
					No published page here.
				</p>{/if}
		{/if}
	{:catch}
		<p role="alert" class="p-8 text-center">Couldn’t open this local site.</p>
	{/await}
{/if}

<Modal
	bind:open={login}
	title="Sandbox sign-in"
	description="Fictional account. Nothing leaves this browser."
>
	<Button onclick={() => signIn(revision)}>Continue as @{handle}</Button>
</Modal>

<style>
	.sandbox {
		position: fixed;
		z-index: 45;
		bottom: 8px;
		left: 8px;
		display: flex;
		gap: 8px;
		align-items: center;
		padding: 0 10px;
		border: 1px solid #d4d4d8;
		border-radius: 999px;
		background: #fffffff2;
		color: #52525b;
		font:
			500 12px/30px system-ui,
			sans-serif;
	}
	/* The editor owns both floating corners. Keep Reset in flow above its sticky toolbar. */
	.editing {
		position: static;
		width: fit-content;
		margin: 4px auto;
	}
	.editing button {
		min-width: 44px;
		min-height: 36px;
	}
	:global(body:has([data-page-editor][inert])) .editing {
		display: none;
	}
	:global(body:has([role='dialog'], dialog[open])) .sandbox {
		visibility: hidden;
	}
	.top {
		top: 8px;
		bottom: auto;
	}
	@media (min-width: 64rem) {
		.published {
			left: auto;
			right: 8px;
		}
		.published a {
			display: none;
		}
	}
	.sandbox :is(button, a) {
		cursor: pointer;
		text-decoration: underline;
	}
</style>
