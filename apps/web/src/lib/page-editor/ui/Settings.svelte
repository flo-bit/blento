<script lang="ts">
	import { listBox } from '#lib/page-blocks/card/model.ts';
	import { Button, Icon, Input } from '@atmo-dev/kit';
	import { Trash2 } from '@sketchyicons/svelte';
	import CardLayout from './CardLayout.svelte';
	import CardTransfer from './CardTransfer.svelte';
	import WebTilePicker from './WebTilePicker.svelte';
	import GrainSource from './GrainSource.svelte';
	import { isSimpleLayout } from '../recipes.ts';
	import SectionOptions from './SectionOptions.svelte';
	import SectionSurfaceGap from './SectionSurfaceGap.svelte';
	import { sectionLook } from '#lib/page/section-look.ts';
	import ImageRatio from './ImageRatio.svelte';
	import CardSize from './CardSize.svelte';
	import Position from './Position.svelte';
	import { readSocial } from '../../page/social.ts';
	import LinkImage from './LinkImage.svelte';
	import { SettingsTextSize, SettingsToggle } from '#lib/cards/_settings/index.ts';
	import { textSizeClasses } from '../../page/cards/text/styles.ts';
	import { textSizeClasses as headingSizes } from '../../page/cards/section/styles.ts';
	import { articleStyle } from '#lib/page/article.ts';
	import CardFields from './CardFields.svelte';
	import Destination from './Destination.svelte';
	import { readDestination } from '../destination.ts';
	import { controlsFor } from '../canvas/controls.ts';
	import { toUri, type PageNode } from '@atmo-dev/kit/page';
	import SourceEditor from './SourceEditor.svelte';
	import { readFeed } from '../../page/feed.ts';
	import CardColor from './CardColor.svelte';
	import CardLook from './CardLook.svelte';
	import SocialShape from './SocialShape.svelte';
	import { sections } from '../../page/sections.ts';
	import { blockOptions, isBlock } from '#lib/page/blocks.ts';
	import { blockSettings } from '#lib/page-blocks/editor.ts';
	import { kindOf } from '../document.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { soloCard } from '#lib/page-blocks/card/solo.ts';
	let {
		ed,
		node,
		split,
		fixed = false,
		structure = false,
		onCanvas = false,
		touch = false
	}: {
		ed: EditorState;
		node: PageNode;
		split: import('#lib/page-blocks/types.ts').SplitControls;
		structure?: boolean;
		onCanvas?: boolean;
		fixed?: boolean;
		touch?: boolean;
	} = $props();
	let preview = $state<LinkImage>();
	// An image link being typed, until it is stored.
	let imageAddress = $state<string>();
	let where = $derived(ed.find(node.id));
	let isSection = $derived(!where?.parent);
	let kind = $derived(kindOf(node));
	let type = $derived(isSection ? undefined : ed.typeOf(node));
	// The one card of a Card section keeps its Looks. A sized one is drawn as in a grid.
	let solo = $derived(isSection ? undefined : soloCard(ed, node));
	let grid = $derived(
		solo ? solo.boxed : !!where?.parent && sections[kindOf(where.parent)].view === 'grid'
	);
	const boxedRow = $derived(
		type && where?.parent && kindOf(where.parent) === 'links' && listBox(type.cardType)
	);
	let controls = $derived(controlsFor(type, grid || !!boxedRow));
	let feed = $derived(isSection ? readFeed(node) : ed.cardFeed(node));
	// Tile cards have a fixed frame like Grid cards, but no individually editable size.
	const tileCard = $derived(
		where?.parent?.preset === 'gallery' &&
			!!type &&
			!controls.image &&
			!feed &&
			type.cardType !== 'grain-gallery'
	);
	const canChangeRatio = $derived.by(() => {
		const parent = where?.parent;
		if (!parent) return false;
		// A sized card is cropped to the section's height instead.
		if (solo) return !solo.boxed;
		const section = kindOf(parent);
		if (section !== 'gallery')
			return section === 'links' || section === 'marquee' || section === 'split';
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
</script>

<div class="grid gap-4">
	{#if isSection}
		{@const Fields = blockSettings(kind)}
		{#if structure && !fixed && isSimpleLayout(kind)}<CardLayout {ed} {node} />{/if}
		{#if isBlock(kind)}
			{#if Fields}<Fields
					{ed}
					{kind}
					section={node}
					options={blockOptions(node)}
					{touch}
					{split}
				/>{/if}
		{:else if kind === 'grid' || kind === 'links' || kind === 'canvas'}<!-- Tools on the canvas. -->
		{:else if feed}
			<SourceEditor {ed} id={node.id} layout onclose={() => (ed.settingsOpen = false)} />
		{:else if kind !== 'profile' && kind !== 'text'}<p
				class="text-base-600 dark:text-base-400 text-[.8125rem]"
			>
				Made in another app. It stays as it is.
			</p>{/if}
		{#if structure && kind !== 'profile'}
			<SectionOptions {ed} {node} {fixed} />
		{/if}
		{#if structure && ed.content[0]?.id !== node.id}
			<SectionSurfaceGap
				look={sectionLook(node)}
				change={(patch) => ed.setSectionLook(node, patch)}
			/>
		{/if}
		{#if structure && !fixed && !onCanvas}
			<div class="-mx-1 -mb-1 flex min-h-8 items-center gap-1">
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
		<SourceEditor {ed} id={node.id} layout onclose={() => (ed.settingsOpen = false)} />
		{#if grid && touch && !solo && !ed.contentOnly}<CardSize {ed} {node} />{/if}
		{#if grid}<CardColor {ed} {node} {surface} button={false} />{/if}
	{:else}
		{#if type?.cardType === 'grain-gallery'}
			<GrainSource {ed} {node} />
		{:else if type?.type === 'webtile'}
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
			{#if group.links.length === 1 && !ed.contentOnly && where?.parent}<SocialShape
					{ed}
					{node}
					row
				/>{/if}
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
			{#if canChangeRatio && !ed.contentOnly}<ImageRatio {ed} {node} />{/if}
			<label class="grid gap-1 text-sm font-medium">
				Alt text
				<Input
					placeholder="Describe for screen readers"
					value={String(data.alt ?? '')}
					oninput={(event) => format({ alt: event.currentTarget.value })}
				/>
			</label>
			<div class="grid gap-1 text-sm font-medium">
				Link
				{#key node.id}<Destination
						{ed}
						placeholder="Optional"
						bind:address={
							() => imageAddress ?? String(data.href ?? ''), (value) => (imageAddress = value)
						}
						onchange={() => {
							const raw = (imageAddress ?? '').trim();
							const href = raw ? readDestination(ed, raw) : '';
							if (href === undefined) return ed.say('Enter a valid address.');
							imageAddress = undefined;
							if (href !== String(data.href ?? '')) format({ href });
						}}
					/>{/key}
			</div>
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
		{:else if type?.type === 'link' && (grid || tileCard)}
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
			{#if data.image && !articleStyle(node)}
				<SettingsToggle
					label="Fill the card with the preview image"
					checked={!!data.showBackgroundImage}
					onCheckedChange={(value) =>
						format({ showBackgroundImage: value, title: data.title || data.domain || data.href })}
				/>
			{/if}
		{:else if controls.kind === 'button' && toUri(ed.settingsOf(node).href)}
			<label class="grid gap-1 text-sm font-medium">
				Secondary text
				<Input
					maxlength={3000}
					placeholder="Optional"
					value={String(ed.settingsOf(node).description ?? '')}
					oninput={(event) => format({ description: event.currentTarget.value || undefined })}
				/>
			</label>
		{:else if controls.extra}{#key ed.historyRevision}<CardFields {ed} {node} />{/key}
		{:else if type?.level !== 'content'}<p class="text-base-600 dark:text-base-400 text-[.8125rem]">
				{type
					? 'Shown as published. Move or resize it here.'
					: 'Made in another app. It stays as it is.'}
			</p>{/if}
		{#if type?.type === 'bigsocial' && !ed.contentOnly}<SocialShape {ed} {node} row={false} />{/if}
		{#if type && (grid || solo || boxedRow || controls.kind === 'button' || type.cardType === 'bigsocial')}<CardLook
				{ed}
				{node}
			/>{/if}
		{#if grid && touch && !solo && !ed.contentOnly}<CardSize {ed} {node} />{/if}
		{#if controls.color && !(controls.image && !grid)}
			<CardColor {ed} {node} {surface} button={!grid && controls.kind === 'button'} />
		{/if}
	{/if}
	{#if !isSection && !ed.contentOnly}
		<CardTransfer {ed} id={node.id} />
		{#if tileCard}
			<Button size="sm" variant="ghost" class="red gap-1.5" onclick={() => ed.remove(node.id)}>
				<Icon img={Trash2} size={15} />Delete {ed.nameOf(node)}
			</Button>
		{/if}
	{/if}
</div>
