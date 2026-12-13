<script lang="ts">
	import { Button, Icon, IconButton, Input } from '@atmo-dev/kit';
	import { ArrowDown, ArrowUp, Trash2 } from '@sketchyicons/svelte';
	import CardLayout from './CardLayout.svelte';
	import CardTransfer from './CardTransfer.svelte';
	import WebTilePicker from './WebTilePicker.svelte';
	import { isSimpleLayout } from '../recipes.ts';
	import SectionOptions from './SectionOptions.svelte';
	import ImageRatio from './ImageRatio.svelte';
	import CardSize from './CardSize.svelte';
	import Position from './Position.svelte';
	import { readSocial } from '../../page/social.ts';
	import LinkImage from './LinkImage.svelte';
	import { SettingsTextSize, SettingsToggle } from '#lib/cards/_settings/index.ts';
	import { textSizeClasses } from '../../page/cards/text/styles.ts';
	import { textSizeClasses as headingSizes } from '../../page/cards/section/styles.ts';
	import CardFields from './CardFields.svelte';
	import { controlsFor } from '../canvas/controls.ts';
	import { toUri, type PageNode } from '@atmo-dev/kit/page';
	import { readFeed, configuredFeed } from '../../page/feed.ts';
	import FeedSettings from './FeedSettings.svelte';
	import CardColor from './CardColor.svelte';
	import { sections } from '../../page/sections.ts';
	import { blockOptions, isBlock } from '#lib/page/blocks.ts';
	import { blockSettings } from '#lib/page-blocks/editor.ts';
	import { kindOf } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		node,
		fixed = false,
		structure = false,
		touch = false
	}: {
		ed: EditorState;
		node: PageNode;
		structure?: boolean;
		fixed?: boolean;
		touch?: boolean;
	} = $props();
	let preview = $state<LinkImage>();
	let where = $derived(ed.find(node.id));
	let isSection = $derived(!where?.parent);
	let kind = $derived(kindOf(node));
	let type = $derived(isSection ? undefined : ed.typeOf(node));
	let grid = $derived(!!where?.parent && sections[kindOf(where.parent)].view === 'grid');
	let controls = $derived(controlsFor(type, grid));
	const canChangeRatio = $derived.by(() => {
		const parent = where?.parent;
		if (!parent) return false;
		const section = kindOf(parent);
		if (section !== 'gallery') return section === 'links' || section === 'marquee';
		const layout = blockOptions(parent).layout;
		return layout === 'Masonry' || layout === 'Justified' || layout === 'Filmstrip';
	});
	function format(patch: Record<string, unknown>) {
		const error = ed.editCard(node, { ...ed.settingsOf(node), ...patch });
		if (error) ed.say(error);
	}
	let surface = $derived(
		node.style?.surface ??
			(!grid && (controls.text || controls.social) ? 'transparent' : (type?.defaultColor ?? 'base'))
	);
	let feed = $derived(isSection ? readFeed(node) : configuredFeed(node));
</script>

<div class="grid gap-4">
	{#if isSection}
		{@const Fields = blockSettings(kind)}
		{#if isBlock(kind)}
			{#if structure && isSimpleLayout(kind)}
				<details class="text-[.8125rem]">
					<summary class="cursor-pointer py-1 font-medium">Change section type</summary>
					<div class="mt-2 grid gap-2"><CardLayout {ed} {node} /></div>
				</details>
			{/if}
			{#if Fields}<Fields {ed} {kind} section={node} options={blockOptions(node)} {touch} />{/if}
		{:else if kind === 'grid' || kind === 'links'}{#if structure}<CardLayout {ed} {node} />{/if}
		{:else if feed}
			<FeedSettings
				{feed}
				publications={ed.publications}
				onchange={(next) => ed.editFeed(node, next)}
			/>
		{:else if kind !== 'profile' && kind !== 'text'}<p
				class="text-base-600 dark:text-base-400 text-[.8125rem]"
			>
				Made in another app. It stays as it is.
			</p>{/if}
		{#if kind !== 'profile' && kind !== 'other'}<SectionOptions
				{ed}
				{node}
				{fixed}
				expanded={!structure && (kind === 'grid' || kind === 'links')}
			/>{/if}
		{#if !fixed}
			<div class="-mx-1 -mb-1 flex min-h-8 items-center gap-1">
				{#if ed.content.length > 1}
					<IconButton
						size="sm"
						label="Move up"
						disabled={ed.content.indexOf(node) <= 0}
						onclick={() => ed.moveSection(node, -1)}
					>
						<Icon img={ArrowUp} size={16} />
					</IconButton>
					<IconButton
						size="sm"
						label="Move down"
						disabled={ed.content.indexOf(node) === ed.content.length - 1}
						onclick={() => ed.moveSection(node, 1)}
					>
						<Icon img={ArrowDown} size={16} />
					</IconButton>
				{/if}
				<Button
					size="sm"
					variant="ghost"
					class="red ml-auto gap-1.5 px-2"
					onclick={() => ed.remove(node.id)}
				>
					<Icon img={Trash2} size={15} />Delete section
				</Button>
			</div>
		{/if}
	{:else if feed}
		<FeedSettings
			{feed}
			publications={ed.publications}
			onchange={(next) => ed.editFeed(node, next)}
		/>
	{:else}
		{#if type?.type === 'webtile'}
			{#key ed.settingsOf(node).uri}<WebTilePicker
					current={String(ed.settingsOf(node).uri)}
					choose={(settings) => {
						const error = ed.editCard(node, settings);
						if (error) ed.say(error);
						else ed.settingsOpen = false;
					}}
				/>{/key}
		{:else if controls.social}
			{@const group = readSocial(node)}
			<Position
				{grid}
				align={group.align}
				vertical={group.verticalAlign}
				onchange={(align, verticalAlign) => {
					const error = ed.saveSocial({ ...group, align, verticalAlign }, node);
					if (error) ed.say(error);
				}}
			/>
		{:else if controls.text}
			{@const data = ed.settingsOf(node)}
			{@const heading = controls.kind === 'section'}
			<div class="grid gap-2">
				<Position
					{grid}
					align={data.textAlign === 'right'
						? 'end'
						: data.textAlign === 'center'
							? 'center'
							: 'start'}
					vertical={data.verticalAlign === 'bottom'
						? 'bottom'
						: data.verticalAlign === 'center' || (!data.verticalAlign && heading)
							? 'center'
							: 'top'}
					onchange={(x, y) =>
						format({
							textAlign: x === 'start' ? 'left' : x === 'end' ? 'right' : 'center',
							...(grid ? { verticalAlign: y } : {})
						})}
				/>
				<SettingsTextSize
					max={(heading ? headingSizes : textSizeClasses).length - 1}
					fallback={heading ? 1 : 0}
					bind:value={
						() => data.textSize as number | undefined, (value) => format({ textSize: value })
					}
				/>
			</div>
		{:else if controls.image}
			{@const data = ed.settingsOf(node)}
			{#if canChangeRatio}<ImageRatio {ed} {node} />{/if}
			<label class="grid gap-1 text-sm font-medium">
				Alt text
				<Input
					placeholder="Describe the image"
					value={String(data.alt ?? '')}
					oninput={(event) => format({ alt: event.currentTarget.value })}
				/>
			</label>
			<label class="grid gap-1 text-sm font-medium">
				URL
				<Input
					inputmode="url"
					placeholder="Add a link (optional)"
					value={String(data.href ?? '')}
					onkeydown={(event) => {
						if (event.key === 'Enter') event.currentTarget.blur();
					}}
					onchange={(event) => {
						const raw = event.currentTarget.value.trim();
						const href = toUri(raw);
						if (raw && !href) {
							event.currentTarget.value = String(data.href ?? '');
							return ed.say('Enter a valid address.');
						}
						format({ href: href ?? '' });
					}}
				/>
			</label>
		{:else if controls.fluid}
			<label class="grid gap-2 text-sm">
				Text size
				<input
					type="range"
					min="0.1"
					max="0.8"
					step="0.01"
					class="accent-accent-500"
					value={Number(ed.settingsOf(node).fontSize ?? 0.33)}
					oninput={(event) => format({ fontSize: event.currentTarget.value })}
				/>
			</label>
		{:else if type?.type === 'link' && grid}
			{@const data = ed.settingsOf(node)}
			{#if data.favicon}<Button
					variant="secondary"
					size="sm"
					onclick={() => format({ favicon: undefined })}
				>
					Remove link icon
				</Button>{/if}
			<LinkImage {ed} {node} bind:this={preview} />
			<div class="flex flex-wrap gap-2">
				<Button size="sm" variant="secondary" onclick={() => preview?.pick()}>
					{data.image ? 'Replace preview image' : 'Add preview image'}
				</Button>
				{#if data.image}<Button
						size="sm"
						variant="ghost"
						onclick={() => format({ image: undefined, showBackgroundImage: false })}
					>
						Remove
					</Button>{/if}
			</div>
			{#if data.image}
				<SettingsToggle
					label="Fill the card with the preview image"
					checked={!!data.showBackgroundImage}
					onCheckedChange={(value) =>
						format({ showBackgroundImage: value, title: data.title || data.domain || data.href })}
				/>
			{/if}
		{:else if controls.extra}{#key ed.historyRevision}<CardFields {ed} {node} />{/key}
		{:else if type?.level !== 'content'}<p class="text-base-600 dark:text-base-400 text-[.8125rem]">
				{type
					? 'Shown as published. Move or resize it here.'
					: 'Made in another app. It stays as it is.'}
			</p>{/if}
		{#if grid && touch}<CardSize {ed} {node} />{/if}
		{#if controls.color}
			<CardColor {ed} {node} {surface} button={!grid && controls.kind === 'button'} />
		{/if}
		<CardTransfer {ed} id={node.id} />
	{/if}
</div>
