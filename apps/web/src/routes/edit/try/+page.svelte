<script lang="ts">
	import { onMount } from 'svelte';
	import PageEditor from '#lib/page-editor/PageEditor.svelte';
	import { guestData, newGuest, readTrial, type Trial } from '#lib/page-editor/guest.ts';
	let trial = $state.raw<Trial>();
	let failed = $state(false);
	onMount(async () => {
		try {
			trial = (await readTrial()) ?? { doc: newGuest() };
		} catch {
			failed = true;
			trial = { doc: newGuest() };
		}
	});
</script>

<svelte:head><meta name="robots" content="noindex" /></svelte:head>
{#if trial}
	<PageEditor
		data={guestData}
		v3={{
			doc: trial.doc,
			views: {},
			write: false,
			base: '',
			guest: { failed, icon: trial.icon }
		}}
	/>
{:else}
	<p role="status" class="p-12 text-center text-sm">Opening your draft…</p>
{/if}
