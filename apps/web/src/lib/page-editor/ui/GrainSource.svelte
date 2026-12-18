<script lang="ts">
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { EditorState } from '../editor.svelte.ts';
	import GrainPicker from './GrainPicker.svelte';
	let {
		ed,
		node,
		onclose = () => (ed.settingsOpen = false)
	}: { ed: EditorState; node: PageNode; onclose?: () => void } = $props();
	const current = $derived(String(ed.settingsOf(node).galleryUri));
</script>

<p class="text-sm">Changing the gallery keeps its layout.</p>
{#key current}
	<GrainPicker
		{ed}
		{current}
		choose={(source) => {
			const error = ed.editCard(node, { ...ed.settingsOf(node), ...source });
			if (error) ed.say(error);
			else onclose();
		}}
	/>
{/key}
