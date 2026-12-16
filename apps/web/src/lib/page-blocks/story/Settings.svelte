<script lang="ts">
	import { Button, Icon, Input, Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { pageUri } from '@atmo-dev/kit/page-editor/core';
	import { Replace } from '@sketchyicons/svelte';
	import { SettingsToggle } from '#lib/cards/_settings/index.ts';
	import type { SettingsProps } from '../types.ts';
	import { patchBlock } from '#lib/page/blocks.ts';
	import { splitSide } from '#lib/page/split.ts';
	import { appearance, photoNode, positions, string } from './story.ts';
	let { ed, section, kind, options, split }: SettingsProps = $props();
	const hero = $derived(kind === 'hero');
	const look = $derived(appearance(options, hero));
	const photo = $derived(section.children?.find(photoNode));
	const mediaCard = $derived(
		!hero && section.children?.some((child) => splitSide(child.style) === 'media')
	);
	const copyCard = $derived(
		!hero && section.children?.some((child) => splitSide(child.style) === 'copy')
	);
	const ownPosition = $derived(ed.arrangement === 'default' && look.phonePosition !== undefined);
	const data = $derived(photo ? ed.settingsOf(photo) : {});
	function set(key: string, value: string | number | boolean) {
		ed.setBlock(
			section,
			key === 'proportion' ? { proportion: value, photoWidth: undefined } : { [key]: value }
		);
	}
	function remove() {
		ed.replaceBlock({
			...patchBlock(section, { phoneFrame: undefined }),
			children: section.children?.filter((node) => node.id !== photo?.id)
		});
	}
</script>

{#snippet choices(key: keyof typeof look, label: string, values: Record<string, string>)}
	<div class="grid gap-1.5 text-sm font-medium">
		{label}{#if key === 'proportion' && look.photoWidth}
			· {look.photoWidth}%{/if}
		<ToggleGroup
			aria-label={label}
			class="grid auto-cols-fr grid-flow-col"
			bind:value={
				() => (key === 'proportion' && look.photoWidth ? '' : String(look[key])),
				(v) => {
					if (v) set(key, v);
				}
			}
		>
			{#each Object.entries(values) as [value, name] (value)}<ToggleGroupItem
					{value}
					class="px-1 text-xs"
				>
					{name}
				</ToggleGroupItem>{/each}
		</ToggleGroup>
	</div>
{/snippet}

{#if kind === 'accordion'}
	<SettingsToggle
		label="Open first answer"
		checked={look.expanded}
		onCheckedChange={(v) => set('expanded', v)}
	/>
{:else if kind === 'timeline'}
	{@render choices('dots', 'Markers', { dot: 'Dots', number: 'Numbers' })}
{:else}
	{#if hero}
		<label class="grid gap-1.5 text-sm font-medium">
			Height
			<Select value={look.height} onchange={(event) => set('height', event.currentTarget.value)}>
				<option value="compact">Compact</option><option value="regular">Regular</option><option
					value="tall"
				>
					Tall
				</option><option value="viewport">Full screen</option>
			</Select>
		</label>
	{:else}
		{#if split}
			{@const stacked = split.stacked(section.id)}
			{@const mediaFirst = stacked ? look.order === 'photo' : look.side === 'left'}
			<div class="grid gap-1.5">
				{#each stacked ? ['Top', 'Bottom'] : ['Left', 'Right'] as position, index (position)}
					{@const side = (index === 0) === mediaFirst ? 'media' : 'copy'}
					{@const card = section.children?.find((child) => splitSide(child.style) === side)}
					<Button
						variant="secondary"
						size="sm"
						class="min-w-0 justify-start gap-2"
						aria-label={`Change ${position.toLowerCase()} card`}
						onclick={() => split.change(section, side)}
					>
						{position} card
						<span class="ml-auto truncate font-normal opacity-75">
							{card ? ed.nameOf(card) : side === 'media' ? 'Photo panel' : 'Title & buttons'}
						</span>
						<Icon img={Replace} size={15} class="shrink-0" />
					</Button>
				{/each}
			</div>
		{/if}
		{#if photo && !mediaCard && ed.pages.length > 1}
			<label class="grid gap-1.5 text-sm font-medium">
				Photo link
				<Select
					value={string(options.projectPage)}
					onchange={(event) =>
						ed.setBlock(section, { projectPage: event.currentTarget.value || undefined })}
				>
					<option value="">None</option>
					{#each ed.pages.filter((page) => page.rkey !== ed.open) as page (page.rkey)}<option
							value={pageUri(ed.doc, page.rkey)}
						>
							{ed.pageTitle(page)}
						</option>{/each}
				</Select>
			</label>
		{/if}
		{#if !mediaCard}{@render choices('side', 'Photo side', { left: 'Left', right: 'Right' })}{/if}
		{@render choices(
			'proportion',
			mediaCard ? `${look.side === 'left' ? 'Left' : 'Right'} column width` : 'Photo width',
			{ small: '38%', half: '50%', large: '62%' }
		)}
		<input
			type="range"
			class="accent-accent-600 w-full cursor-pointer"
			min="28"
			max="68"
			aria-label={mediaCard ? 'Column width on wide screens' : 'Photo width on wide screens'}
			value={look.photoWidth ??
				(look.proportion === 'small' ? 38 : look.proportion === 'large' ? 62 : 50)}
			oninput={(event) =>
				ed.setBlock(section, { photoWidth: event.currentTarget.valueAsNumber }, 'photoWidth')}
		/>
		{#if !mediaCard}{@render choices('shape', 'Photo shape', {
				portrait: 'Portrait',
				square: 'Square',
				landscape: 'Wide'
			})}{/if}
		{@render choices(
			'order',
			'On phones',
			mediaCard || copyCard
				? {
						photo: look.side === 'left' ? 'Left first' : 'Right first',
						text: look.side === 'left' ? 'Right first' : 'Left first'
					}
				: { photo: 'Photo first', text: 'Text first' }
		)}
	{/if}
	{#if !copyCard}<div class="flex items-center justify-between gap-2 text-sm font-medium">
			{ownPosition ? 'Phone text position' : 'Text position'}
			<div
				role="group"
				aria-label="Text position"
				class="bg-base-100 dark:bg-base-800 grid grid-cols-3 gap-0.5 rounded-xl p-1"
			>
				{#each positions as position, i (position)}
					<button
						class="hover:bg-base-200 dark:hover:bg-base-700 aria-pressed:bg-accent-600 grid h-8 w-11 cursor-pointer place-items-center rounded-lg aria-pressed:text-white"
						type="button"
						title={position}
						aria-label={position}
						aria-pressed={i === (ownPosition ? look.phonePosition : look.position)}
						onclick={() => set(ownPosition ? 'phonePosition' : 'position', i)}
					>
						<span class="size-1.5 rounded-full bg-current"></span>
					</button>
				{/each}
			</div>
		</div>{/if}
	{#if hero && !photo}
		{@render choices('tone', 'Panel color', {
			clear: 'None',
			accent: 'Accent',
			gradient: 'Gradient'
		})}
	{:else if hero}
		{@render choices('ink', 'Text color', { light: 'Light', dark: 'Dark' })}
		<label class="grid gap-2 text-sm font-medium">
			<span class="flex justify-between">Overlay<span>{look.overlay}%</span></span>
			<input
				class="accent-accent-600 w-full cursor-pointer"
				type="range"
				min="0"
				max="100"
				aria-label="Overlay"
				value={look.overlay}
				oninput={(event) =>
					ed.setBlock(section, { overlay: event.currentTarget.valueAsNumber }, 'overlay')}
			/>
		</label>
	{/if}
	{#if photo}
		{#if !hero}
			<label class="grid gap-1.5 text-sm font-medium">
				Alt text
				<Input
					value={string(data.alt)}
					maxlength={1000}
					placeholder="Describe the photo"
					oninput={(event) => {
						if (photo) {
							const error = ed.editCard(photo, { ...data, alt: event.currentTarget.value });
							if (error) ed.say(error);
						}
					}}
				/>
			</label>
		{/if}
		<Button variant="ghost" size="sm" onclick={remove}>Remove photo</Button>
	{/if}
{/if}
