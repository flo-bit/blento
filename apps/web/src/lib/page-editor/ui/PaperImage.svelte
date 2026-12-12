<script lang="ts">
	import { Button, Icon, IconButton, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { Image, X } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { EditorState } from '../editor.svelte.ts';
	import { photoLook } from '#lib/page/section-photo.ts';
	import { adjustPaper, uploadPaper } from '../section-photo.ts';
	import { accepts } from '#lib/page-blocks/media/upload.ts';
	let { ed, section, photo }: { ed: EditorState; section: PageNode; photo?: PageNode } = $props();
	const look = $derived(photo && photoLook(photo));
	let picker: HTMLInputElement;
	let owner: string;
	function choose() {
		owner = ed.open;
		picker.value = '';
		picker.click();
	}
</script>

<input
	hidden
	type="file"
	aria-label="Section background file"
	accept={accepts}
	bind:this={picker}
	onchange={() => {
		const file = picker.files?.[0];
		if (file && ed.open === owner) uploadPaper(ed, section, file);
	}}
/>
<div class="flex items-center gap-1">
	<Button size="sm" variant="secondary" class="min-w-0 flex-1" onclick={choose}>
		<Icon img={Image} size={16} />{photo ? 'Replace background' : 'Add background photo'}
	</Button>
	{#if photo}<IconButton
			size="sm"
			label="Remove background photo"
			onclick={() => ed.remove(photo!.id)}
		>
			<Icon img={X} size={16} />
		</IconButton>{/if}
</div>
{#if photo && look}
	<label class="flex items-center gap-2">
		Overlay <input
			aria-label="Background overlay"
			class="accent-accent-500 min-w-0 flex-1"
			type="range"
			min="0"
			max="100"
			value={look.shade}
			oninput={(event) => adjustPaper(ed, photo!, { shade: event.currentTarget.valueAsNumber })}
		/> <span class="min-w-9 text-right tabular-nums">{look.shade}%</span>
	</label>
	<ToggleGroup
		aria-label="Background contrast"
		class="grid w-full grid-cols-2"
		bind:value={
			() => look!.ink,
			(value) => {
				if (value === 'dark' || value === 'light') adjustPaper(ed, photo!, { ink: value });
			}
		}
	>
		<ToggleGroupItem value="light">Light text</ToggleGroupItem><ToggleGroupItem value="dark">
			Dark text
		</ToggleGroupItem>
	</ToggleGroup>
{/if}
