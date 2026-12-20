<script lang="ts">
	import { Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { fonts, RADII, SURFACES } from '@atmo-dev/kit/page-theme';
	import { typeChoice, typeOptions } from '#lib/page/typography.ts';
	import type { Tweaks } from '../design/catalog.ts';

	let {
		shown,
		tweak
	}: {
		shown: Tweaks;
		tweak: <K extends keyof Tweaks>(key: K, value: Tweaks[K]) => void;
	} = $props();
	const rhythm = [
		['headingTracking', 'Heading spacing'],
		['bodyLeading', 'Line height'],
		['textMeasure', 'Text width']
	] as const;
	const roles = [
		['headingFont', 'Headings'],
		['bodyFont', 'Body text']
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
	const families = Object.values(fonts);
</script>

{#snippet corners(key: 'cardRadius' | 'buttonRadius', label: string)}
	<label>
		<span>{label}</span>
		<Select
			aria-label={label}
			value={shown[key]}
			onchange={(event) =>
				tweak(
					key,
					RADII.find((radius) => radius === event.currentTarget.value)
				)}
		>
			{#each RADII as radius (radius)}<option value={radius}>{radii[radius]}</option>{/each}
		</Select>
	</label>
{/snippet}

<div class="fine" role="group" aria-label="Fonts and shapes">
	<div class="fields">
		{#each roles as [key, title] (key)}
			<label>
				<span>{title}</span>
				<Select
					aria-label={title}
					value={shown[key]}
					onchange={(event) =>
						tweak(key, families.find(({ id }) => id === event.currentTarget.value)?.id)}
				>
					{#each families as face (face.id)}<option value={face.id}>{face.family}</option>{/each}
				</Select>
			</label>
		{/each}
		{@render corners('cardRadius', 'Corners')}
		<label>
			<span>Cards</span>
			<Select
				aria-label="Cards"
				value={shown.surface}
				onchange={(event) =>
					tweak(
						'surface',
						SURFACES.find((style) => style === event.currentTarget.value)
					)}
			>
				{#each SURFACES as surface (surface)}<option value={surface}>
						{surfaces[surface]}
					</option>{/each}
			</Select>
		</label>
	</div>
	<details>
		<summary class="cursor-pointer px-1 pt-2 pb-1 font-medium">Text spacing and buttons</summary>
		<div class="fields">
			{#each rhythm as [key, title] (key)}
				<label>
					<span>{title}</span>
					<Select
						aria-label={title}
						value={shown[key] ?? 'auto'}
						onchange={(event) => {
							const value = event.currentTarget.value;
							tweak(key, value === 'auto' ? value : typeChoice(key, value));
						}}
					>
						<option value="auto">Auto</option>
						{#each typeOptions[key] as option (option)}
							<option value={option}>{option[0].toUpperCase() + option.slice(1)}</option>
						{/each}
					</Select>
				</label>
			{/each}
			{@render corners('buttonRadius', 'Button corners')}
		</div>
		<div class="mt-2 grid gap-1">
			<span class="px-1 font-medium">Button style</span>
			<ToggleGroup
				aria-label="Button style"
				class="grid w-full grid-cols-4"
				bind:value={
					() => shown.buttonStyle ?? 'auto',
					(v) => tweak('buttonStyle', v === 'auto' ? v : typeChoice('buttonStyle', v))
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
	</details>
</div>

<style>
	.fine {
		max-width: calc(100vw - 16px);
		padding: 8px;
		border-radius: 18px;
		background: #fff;
		box-shadow:
			0 0 0 0.5px #18181b80,
			0 4px 14px #09090b26;
		color: #18181b;
		font-size: 12px;
		line-height: 1.25;
	}
	/* On shorter screens the enclosing fan scrolls instead. */
	@media (height >= 480px) {
		.fine {
			overflow: auto;
			overscroll-behavior: contain;
		}
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 9rem));
		gap: 6px;
	}
	label {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 3px;
		min-width: 0;
	}
	label > span {
		padding-inline: 4px;
		font-weight: 500;
	}
	@media (width < 560px) {
		.fields {
			grid-template-columns: repeat(2, minmax(0, 9rem));
		}
	}
</style>
