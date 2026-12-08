<script lang="ts">
	/**
	 * A new site's second question, after the kind of its first page: its look. Optional: the
	 * classic look is chosen already, and "Skip" keeps it. Changed later under Look in the top bar.
	 */
	import { onMount } from 'svelte';
	import { Button } from '@atmo-dev/kit';
	import { readLook, setColor, setPreset } from '../look.ts';
	import type { EditorDoc } from '../tree.ts';
	import LookPicker from './LookPicker.svelte';

	let {
		doc,
		avatar,
		name,
		ondone
	}: {
		doc: EditorDoc;
		avatar?: string;
		name?: string;
		ondone: () => void;
	} = $props();

	// What the site had before this step: "Skip" puts it back.
	// svelte-ignore state_referenced_locally
	const before = structuredClone(doc.site.value.theme);
	let rev = $state(0);
	const look = $derived.by(() => {
		void rev;
		return readLook(doc);
	});
	const theme = $derived.by(() => {
		void rev;
		return doc.site.value.theme;
	});

	let ready = $state(false);
	onMount(() => (ready = true));
</script>

<div
	class="bg-base-50 dark:bg-base-950 fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-4 pt-20 pb-10 sm:items-center"
	data-atmo-first-look
	data-ready={ready || undefined}
>
	<div class="w-full max-w-md">
		<h1
			class="font-hand text-base-950 dark:text-base-50 mb-6 text-center text-2xl font-bold sm:text-3xl"
		>
			Pick a look
		</h1>
		<LookPicker
			{look}
			site={theme}
			{avatar}
			{name}
			full={false}
			onpreset={(id) => {
				setPreset(doc, id);
				rev++;
			}}
			oncolor={(role, color) => {
				setColor(doc, role, color);
				rev++;
			}}
		/>
		<div class="mt-8 flex items-center justify-end gap-2">
			<Button
				variant="ghost"
				onclick={() => {
					doc.site.value.theme = before;
					ondone();
				}}
			>
				Skip
			</Button>
			<Button onclick={ondone}>Continue</Button>
		</div>
	</div>
</div>
