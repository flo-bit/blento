<script lang="ts">
	import { onMount } from 'svelte';
	import PageEditor from '#lib/page-editor/PageEditor.svelte';
	import {
		guestData,
		newGuest,
		readTrial,
		trialWriter,
		type Trial,
		type TrialWriter
	} from '#lib/page-editor/guest.ts';
	let trial = $state.raw<Trial & { writer: TrialWriter }>();
	let failed = $state(false);
	onMount(async () => {
		try {
			const saved = await readTrial();
			trial = { ...(saved ?? { doc: newGuest() }), writer: trialWriter(saved) };
		} catch {
			failed = true;
			trial = { doc: newGuest(), writer: trialWriter() };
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
			guest: { failed, siteFiles: trial.siteFiles, writer: trial.writer }
		}}
	/>
{:else}
	<p role="status" class="p-12 text-center text-sm">Opening your draft…</p>
{/if}
