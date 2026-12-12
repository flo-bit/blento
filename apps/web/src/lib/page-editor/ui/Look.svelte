<script lang="ts">
	// The site's look, in Site settings: a preset (each shown as a small page with the site's own
	// colours), accent and base colour, and light/dark. Written into `site.theme` (the kit's look
	// edits), so it undoes like every other change.
	import {
		Button,
		Icon,
		PalettePicker,
		ToggleGroup,
		ToggleGroupItem,
		type AccentColor,
		type BaseColor
	} from '@atmo-dev/kit';
	import { PRESETS, readLook, SCHEME_OPTIONS, toDraft } from '@atmo-dev/kit/page-editor/core';
	import { adoptCss, previewTheme } from '#lib/atmo/theme.ts';
	import { resolveTheme } from '@atmo-dev/kit/page-theme';
	import { Sparkles } from '@sketchyicons/svelte';
	import { mixName, surprise } from '../appearance.ts';
	import LookPreview from './LookPreview.svelte';
	import type { EditorState } from '../editor.svelte.ts';

	let { ed, avatar, name }: { ed: EditorState; avatar?: string; name?: string } = $props();

	let look = $derived(readLook(toDraft(ed.doc)));
	let site = $derived(ed.doc.site.value.theme);
	const current = $derived(resolveTheme(site));
	const mix = $derived(mixName(current));
	let previews = $derived(
		PRESETS.map((preset) => ({
			...preset,
			theme: previewTheme(site, preset.id, `[data-look-preview='${preset.id}']`)
		}))
	);
	$effect(() => adoptCss(previews.map((preview) => preview.theme.css).join('')));
</script>

<div class="@container/look grid gap-5">
	<div class="flex items-center justify-between gap-2">
		<span
			aria-live="polite"
			class="min-w-0 truncate text-sm font-semibold"
			style:font-family={mix ? current.headingFont.stack : undefined}
		>
			{mix ?? 'Appearance'}
		</span>
		<Button size="sm" variant="secondary" class="shrink-0" onclick={() => ed.edit(surprise)}>
			<Icon img={Sparkles} size={16} />Surprise me
		</Button>
	</div>
	<div role="radiogroup" aria-label="Look" class="grid grid-cols-2 gap-3.5">
		{#each previews as preview (preview.id)}
			{@const chosen = look.preset === preview.id}
			<button
				type="button"
				role="radio"
				aria-checked={chosen}
				aria-label={preview.name}
				class="group rounded-ui outline-accent-600 flex min-w-0 cursor-pointer flex-col gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
				onclick={() => ed.setPreset(preview.id)}
			>
				<span
					class={[
						'rounded-ui ring-offset-base-50 dark:ring-offset-base-900 block w-full overflow-hidden ring-offset-2',
						chosen
							? 'ring-accent-600 dark:ring-accent-400 ring-2'
							: 'ring-base-300 group-hover:ring-base-400 dark:ring-base-700 ring-1'
					]}
				>
					<LookPreview id={preview.id} scheme={preview.theme.scheme} {avatar} {name} />
				</span>
				<span
					class={[
						'px-0.5 text-xs',
						chosen
							? 'text-base-950 dark:text-base-50 font-medium'
							: 'text-base-600 dark:text-base-400'
					]}
				>
					{preview.name}
				</span>
			</button>
		{/each}
	</div>
	<PalettePicker
		class="[&_button]:justify-self-center [&_fieldset>div]:grid [&_fieldset>div]:grid-cols-6 [&_fieldset>div]:gap-x-2 @min-[316px]/look:[&_fieldset>div]:grid-cols-9"
		accent={(look.accent ?? 'pink') as AccentColor}
		base={(look.base ?? 'stone') as BaseColor}
		onchange={(palette) => {
			if (palette.accent !== look.accent) ed.setColor('accent', palette.accent);
			if (palette.base !== look.base) ed.setColor('base', palette.base);
		}}
	/>
	<ToggleGroup
		class="w-fit"
		aria-label="Mode"
		bind:value={
			() => look.scheme,
			(value) => void (value && ed.setScheme(value as (typeof SCHEME_OPTIONS)[number]['value']))
		}
	>
		{#each SCHEME_OPTIONS as option (option.value)}
			<ToggleGroupItem value={option.value}>{option.label}</ToggleGroupItem>
		{/each}
	</ToggleGroup>
</div>
