<script lang="ts">
	import { Button, Checkbox, Label, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { patchBlock } from '#lib/page/blocks.ts';
	import { surfaces, textures, withSectionLook, type SectionLook } from '#lib/page/section-look.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { photoFor } from '../section-photo.ts';
	import PaperImage from './PaperImage.svelte';
	import { splitPanel } from '#lib/page/split.ts';
	let {
		ed,
		section,
		look
	}: {
		ed: EditorState;
		section: PageNode;
		look: SectionLook;
	} = $props();
	function change(patch: SectionLook) {
		// Replace a covering Hero fill in the same history entry, but never its photo.
		if (
			section.preset === 'hero' &&
			('surface' in patch || patch.texture) &&
			document.querySelector(
				`[data-section="${CSS.escape(section.id)}"] .story-feature.hero:is(.gradient,.accent)`
			)
		) {
			ed.replaceBlock(withSectionLook(patchBlock(section, { tone: 'clear' }), patch));
		} else ed.setSectionLook(section, patch);
	}
	const photo = $derived(photoFor(ed, section.id));
	const panel = $derived(splitPanel(section));
	const names = {
		plain: 'Plain',
		accent: 'Accent',
		wash: 'Tint',
		gradient: 'Gradient',
		glow: 'Glow',
		dusk: 'Dusk',
		solid: 'Custom'
	};
	function paint(value: string) {
		const surface = surfaces.find((item) => item === value);
		if (panel || look.surface !== surface) change({ surface });
	}
</script>

{#if panel && (photo || look.surface)}
	<!-- Two existing layers: let the author uncover the original background. -->
	<Button size="sm" variant="secondary" onclick={() => change({ surface: look.surface })}>
		Remove inset color
	</Button>
{/if}
{#if !photo}
	<div class="grid gap-1.5">
		<span class="text-xs font-medium">Background</span>
		<ToggleGroup
			aria-label="Background"
			class="grid w-full grid-cols-4 gap-1 bg-transparent! p-0 shadow-none!"
			bind:value={() => panel ?? look.surface ?? 'none', (v) => v && paint(v)}
		>
			{#each ['none' as const, ...surfaces] as option (option)}
				<ToggleGroupItem
					value={option}
					class="data-[state=on]:border-accent-500 grid min-w-0 justify-items-center gap-1 rounded-xl! border border-transparent px-1 py-1.5 text-[0.6875rem]"
				>
					<span
						data-card-palette
						class="sample"
						data-paper-sample
						data-surface={option}
						style:background-color={option === 'solid' ? (look.color ?? '#f6dfbc') : undefined}
					></span>
					{option === 'none' ? 'None' : names[option]}
				</ToggleGroupItem>
			{/each}
		</ToggleGroup>
	</div>
	{#if !panel && look.surface === 'solid'}
		<label class="flex items-center justify-between">
			Color
			<input
				type="color"
				class="h-9 w-20 cursor-pointer"
				value={look.color ?? '#f6dfbc'}
				onchange={(e) => change({ color: e.currentTarget.value })}
			/>
		</label>
	{/if}
{/if}
{#if section.preset !== 'hero' || photo}<PaperImage {ed} {section} {photo} />{/if}
<ToggleGroup
	aria-label="Texture"
	class="grid w-full grid-cols-4"
	bind:value={
		() => look.texture ?? 'none',
		(v) => v && change({ texture: textures.find((item) => item === v) })
	}
>
	{#each ['none', ...textures] as pattern (pattern)}
		<ToggleGroupItem value={pattern} class="min-w-0 px-0 py-2 text-xs">
			{pattern === 'none' ? 'Smooth' : pattern[0].toUpperCase() + pattern.slice(1)}
		</ToggleGroupItem>
	{/each}
</ToggleGroup>
{#if look.surface || look.texture || photo}
	<Label>
		<Checkbox
			checked={look.corners ? look.corners === 'round' : look.width !== 'full'}
			onchange={(e) => change({ corners: e.currentTarget.checked ? 'round' : 'square' })}
		/>Rounded corners
	</Label>
{/if}

<style>
	.sample {
		width: 100%;
		height: 2rem;
		border-radius: 0.5rem;
		box-shadow: inset 0 0 0 1px #8883;
		background: var(--frame-bg, transparent);
	}
	[data-surface='none'] {
		background: repeating-conic-gradient(#8883 0 25%, transparent 0 50%) 0 0 / 10px 10px;
	}
</style>
