<script lang="ts">
	import { getPageHost, noAction } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import type { Activity } from './activity.ts';
	import { checkRelayed, clientLink, type ForMyClient } from './client.ts';

	// The app that wrote the activity: its logo in a corner, and the whole card opens the activity
	// there. From what the page loaded, else asked once through the host.
	let { activity, editing = false }: { activity?: Activity; editing?: boolean } = $props();
	const host = getPageHost();
	const qr = host.qr ?? noAction;

	let asked = $state<ForMyClient>();
	const stored = $derived(
		activity?.clientId ? checkRelayed(activity.client, activity.clientId) : undefined
	);
	const client = $derived(stored ?? asked);
	const href = $derived(safeHref(clientLink(client, activity?.uri)));
	const logo = $derived(safeSrc(client?.logo));
	let broken = $state(false);

	$effect(() => {
		const id = activity?.clientId;
		asked = undefined;
		if (!id || stored || !host.forMyClient) return;
		const controller = new AbortController();
		host.forMyClient(id, controller.signal).then(
			(value) => (asked = value),
			() => {}
		);
		return () => controller.abort();
	});
</script>

{#if client}
	{#if href && !editing}
		<a
			class="cover focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-current"
			{href}
			target="_blank"
			rel="noopener noreferrer"
			aria-label="Open in {client.name}"
			use:qr={{ context: { title: activity?.title || client.name } }}
		></a>
	{/if}
	{#if logo && !broken}
		<img class="logo" src={logo} alt="" title={client.name} onerror={() => (broken = true)} />
	{/if}
{/if}

<style>
	.cover {
		position: absolute;
		inset: 0;
		z-index: 1;
		border-radius: var(--card-inner-radius, inherit);
	}
	.logo {
		position: absolute;
		top: calc(var(--inset, 1rem) - 0.1rem);
		right: calc(var(--inset, 1rem) - 0.1rem);
		width: 1.1rem;
		height: 1.1rem;
		border-radius: 0.3rem;
		object-fit: cover;
		opacity: 0.85;
		pointer-events: none;
	}
</style>
