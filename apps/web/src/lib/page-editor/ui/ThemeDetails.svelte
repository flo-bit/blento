<script lang="ts">
	import { Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { fonts, resolveFont, resolveTheme, RADII, SURFACES } from '@atmo-dev/kit/page-theme';
	import type { EditorState } from '../editor.svelte.ts';
	import { readType, typeOptions } from '#lib/page/typography.ts';
	import { setType } from '../appearance.ts';
	import TypePairs from './TypePairs.svelte';
	let { ed }: { ed: EditorState } = $props();
	const current = $derived(resolveTheme(ed.doc.site.value.theme));
	const type = $derived(readType(ed.doc.site.value.theme));
	const rhythm = [
		['headingTracking', 'Heading spacing'],
		['bodyLeading', 'Line height'],
		['textMeasure', 'Text width']
	] as const;
	const roles = [
		['headingFont', 'Headings'],
		['bodyFont', 'Body text']
	] as const;
	const corners = [
		['cardRadius', 'Card corners'],
		['buttonRadius', 'Button corners']
	] as const;
	const radii = {
		none: 'Square',
		sm: 'Subtle',
		md: 'Soft',
		lg: 'Rounded',
		xl: 'Extra round',
		full: 'Pill'
	};
	const surfaces = { flat: 'Flat', bordered: 'Border', elevated: 'Shadow' };
	const labels = {
		geist: 'Sans',
		'geist-mono': 'Mono',
		'source-serif-4': 'Serif',
		nunito: 'Round'
	};
	const families = Object.values(fonts);
	function change(
		key: (typeof roles)[number][0] | (typeof corners)[number][0] | 'surface',
		value: string
	) {
		if (!value) return;
		const font = families.find((font) => font.id === value);
		const choice =
			key === 'surface'
				? SURFACES.find((style) => style === value)
				: key === 'cardRadius' || key === 'buttonRadius'
					? RADII.find((radius) => radius === value)
					: font && { family: font.family, generic: font.generic };
		if (choice)
			ed.edit((draft) => {
				draft.site.value.theme = {
					...(draft.site.value.theme as Record<string, unknown> | undefined),
					[key]: choice
				};
			});
	}
</script>

<details class="@container/details text-sm">
	<summary class="cursor-pointer font-medium">Fonts & corners</summary>
	<div class="mt-3 grid gap-4">
		<TypePairs {ed} />
		{#each roles as [key, title] (key)}
			<div class="grid gap-1.5">
				<span class="text-xs font-medium">{title}</span>
				<ToggleGroup
					aria-label={title}
					class="grid w-full grid-cols-4 gap-1 bg-transparent! p-0 shadow-none!"
					bind:value={() => current[key].id, (v) => change(key, v)}
				>
					{#each families as face (face.id)}
						<ToggleGroupItem
							value={face.id}
							aria-label={face.family}
							class="border-base-200 dark:border-base-700 data-[state=on]:border-accent-500 data-[state=on]:bg-accent-500/10! grid min-w-0 justify-items-center gap-1 rounded-xl! border px-0 py-2"
						>
							<span
								class="text-xl"
								class:font-bold={key === 'headingFont'}
								style:font-family={resolveFont(face).stack}
							>
								Aa
							</span>
							<span class="text-[.6875rem]">{labels[face.id]}</span>
						</ToggleGroupItem>
					{/each}
				</ToggleGroup>
			</div>
		{/each}
		<details>
			<summary class="cursor-pointer text-xs font-medium">Text spacing</summary>
			<div class="mt-2 grid gap-2">
				{#each rhythm as [key, title] (key)}
					<label class="grid grid-cols-2 items-center gap-2 text-xs">
						{title}
						<Select
							aria-label={title}
							value={type[key] ?? 'auto'}
							onchange={(event) =>
								ed.edit((draft) => setType(draft, key, event.currentTarget.value))}
						>
							<option value="auto">Auto</option>
							{#each typeOptions[key] as option (option)}
								<option value={option}>{option[0].toUpperCase() + option.slice(1)}</option>
							{/each}
						</Select>
					</label>
				{/each}
			</div>
		</details>
		<div class="grid gap-1.5">
			<span class="text-xs font-medium">Buttons</span>
			<ToggleGroup
				aria-label="Button style"
				class="grid w-full grid-cols-4"
				bind:value={
					() => type.buttonStyle ?? 'auto',
					(v) => ed.edit((draft) => setType(draft, 'buttonStyle', v))
				}
			>
				{#each ['auto', ...typeOptions.buttonStyle] as option (option)}
					<ToggleGroupItem value={option} class="min-w-0 px-0 py-2 text-xs">
						<span
							class={[
								'rounded-md px-1.5 py-0.5',
								option === 'solid' && 'bg-base-900 dark:bg-base-100 text-white dark:text-black',
								option === 'outline' && 'ring-1 ring-current',
								option === 'print' && 'shadow-[2px_2px_currentColor] ring-1 ring-current'
							]}
						>
							{option[0].toUpperCase() + option.slice(1)}
						</span>
					</ToggleGroupItem>
				{/each}
			</ToggleGroup>
		</div>
		<div class="grid gap-2 @min-[20rem]/details:grid-cols-2">
			{#each corners as [key, title] (key)}
				<label class="grid min-w-0 gap-1.5 text-xs font-medium">
					{title}
					<Select
						aria-label={title}
						value={current[key]}
						onchange={(e) => change(key, e.currentTarget.value)}
					>
						{#each RADII as radius (radius)}<option value={radius}>{radii[radius]}</option>{/each}
					</Select>
				</label>
			{/each}
		</div>
		<ToggleGroup
			aria-label="Card surface"
			class="grid w-full grid-cols-3"
			bind:value={() => current.surface, (v) => change('surface', v)}
		>
			{#each SURFACES as surface (surface)}<ToggleGroupItem value={surface} class="px-1 text-xs">
					{surfaces[surface]}
				</ToggleGroupItem>{/each}
		</ToggleGroup>
	</div>
</details>
