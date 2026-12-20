<script lang="ts">
	import { profileOf } from '../document.ts';
	import { Checkbox, Label, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import type { StoredPage } from '@atmo-dev/kit/page-editor/core';
	import { pictureHidden, profileStyle, readHeader } from '#lib/page/header.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let { ed, page }: { ed: EditorState; page: StoredPage } = $props();
	const position = $derived(ed.profileOf(page));
	const style = $derived(profileStyle(readHeader(page.value.theme)));
	function change(value: string) {
		if (value === 'compact' || value === 'center') ed.setProfile(page, 'top', value);
		if (value === 'top' || value === 'side' || value === 'none') ed.setProfile(page, value);
	}
</script>

<ToggleGroup
	aria-label="Profile"
	class="flex w-fit flex-wrap max-sm:[&>button]:px-2"
	bind:value={() => (position === 'none' ? 'none' : (style ?? position)), change}
>
	<ToggleGroupItem value="top">Top</ToggleGroupItem>
	<ToggleGroupItem value="center">Center</ToggleGroupItem>
	<ToggleGroupItem value="side">Side</ToggleGroupItem>
	<ToggleGroupItem value="compact">Compact</ToggleGroupItem>
	<ToggleGroupItem value="none">Off</ToggleGroupItem>
</ToggleGroup>
{#if position !== 'none'}
	<Label>
		<Checkbox
			checked={!pictureHidden(profileOf(page))}
			onchange={(event) => ed.showPicture(page, event.currentTarget.checked)}
		/>Show picture
	</Label>
{/if}
