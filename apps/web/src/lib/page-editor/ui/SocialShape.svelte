<script lang="ts">
	// A single social link drawn as one large icon or as a row of icons. Same link either way.
	import type { PageNode } from '@atmo-dev/kit/page';
	import { SettingsSegmented } from '#lib/cards/_settings/index.ts';
	import type { EditorState } from '../editor.svelte.ts';
	let { ed, node, row }: { ed: EditorState; node: PageNode; row: boolean } = $props();
</script>

<SettingsSegmented
	label="Show as"
	options={[
		{ value: 'single', label: 'Large icon' },
		{ value: 'row', label: 'Icon row' }
	]}
	bind:value={
		() => (row ? 'row' : 'single'),
		(value) => {
			if (value === (row ? 'row' : 'single')) return;
			const error = ed.setSocialShape(node, value);
			if (error) ed.say(error);
		}
	}
/>
