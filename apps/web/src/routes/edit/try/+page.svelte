<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '@atmo-dev/kit';
	import { localProjects } from '#lib/page/projects.ts';
	import PageEditor from '#lib/page-editor/PageEditor.svelte';
	import {
		openProjectTrial,
		guestData,
		newGuest,
		readTrial,
		trialWriter,
		type Trial,
		type TrialWriter
	} from '#lib/page-editor/guest.ts';
	let trial = $state.raw<Trial & { writer: TrialWriter }>();
	let failed = $state(false);
	onMount(read);
	async function read() {
		failed = false;
		try {
			if (localProjects) {
				trial = await openProjectTrial();
				return;
			}
			const saved = await readTrial();
			trial = { ...(saved ?? { doc: newGuest() }), writer: trialWriter(saved) };
		} catch {
			failed = true;
		}
	}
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
{:else if failed}
	<div class="mx-auto grid max-w-sm gap-3 px-4 py-12 text-center">
		<p role="alert">We couldn’t read the draft in this browser.</p>
		<Button onclick={read}>Retry reading</Button>
		{#if !localProjects}<Button
				variant="ghost"
				onclick={() => (trial = { doc: newGuest(), writer: trialWriter() })}
			>
				Continue without saving
			</Button>{/if}
	</div>
{:else}
	<p role="status" class="p-12 text-center text-sm">Opening your draft…</p>
{/if}
