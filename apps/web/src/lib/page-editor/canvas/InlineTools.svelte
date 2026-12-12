<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Icon, IconButton, Input } from '@atmo-dev/kit';
	import { Image, Tag } from '@sketchyicons/svelte';
	import { toUri, appLinkUri, type PageNode } from '@atmo-dev/kit/page';
	import { SettingsTextSize } from '#lib/cards/_settings/index.ts';
	import { textSizeClasses } from '../../page/cards/text/styles.ts';
	import { textSizeClasses as headings } from '../../page/cards/section/styles.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { controlsFor } from './controls.ts';
	import CardFields from '../ui/CardFields.svelte';
	import SocialEditor from '../ui/SocialEditor.svelte';
	import Position from '../ui/Position.svelte';
	import { cellOf } from '../document.ts';
	import { presetsFor } from './rules.ts';
	let {
		ed,
		node,
		grid,
		touch = false
	}: { ed: EditorState; node: PageNode; grid: boolean; touch?: boolean } = $props();
	let type = $derived(ed.typeOf(node));
	let controls = $derived(controlsFor(type, grid));
	let sizes = $derived(
		touch && grid && type?.size?.resizable !== false
			? presetsFor(controls.definition, ed.arrangement === 'default')
			: []
	);
	let data = $derived(ed.settingsOf(node));
	let heading = $derived(controls.kind === 'section');
	let button = $derived(controls.kind === 'button');
	let label = $derived(type?.caption === 'title' ? String(data.label ?? '') : (node.label ?? ''));
	let file = $state<HTMLInputElement>();
	let container = $state<HTMLElement>();
	let addingLabel = $state(false);
	let error = $state('');
	function edit(patch: Record<string, unknown>) {
		const current = ed.find(node.id)?.node;
		if (!current) return;
		error = ed.editCard(current, { ...ed.settingsOf(current), ...patch }) ?? '';
	}
	function url(input: HTMLInputElement) {
		const raw = input.value.trim();
		const href = toUri(raw) ?? (controls.kind === 'link' ? appLinkUri(raw) : undefined);
		if (!href && (raw || !controls.image)) {
			input.value = String(data.href ?? '');
			error = 'Enter a valid address.';
			return;
		}
		if ((href ?? '') !== String(data.href ?? '')) edit({ href: href ?? '' });
	}
	function replace(image?: File) {
		if (!image) return;
		if (
			!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(image.type) ||
			image.size > 10 * 1024 * 1024
		) {
			error = 'Choose an image under 10 MB.';
			return;
		}
		error = '';
		ed.addImageFile(image, node);
	}
	const field = 'h-9 min-w-0 text-sm';
</script>

{#if controls.inline || sizes.length > 1}
	<!-- The wrapper isolates child control events from the page's click-to-deselect. -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div
		data-inline-tools
		role="group"
		aria-label="Edit {ed.nameOf(node)}"
		bind:this={container}
		class="border-base-300 bg-base-50 text-base-950 dark:border-base-700 dark:bg-base-900 dark:text-base-50 grid w-full min-w-0 gap-1.5 rounded-2xl border p-1.5 font-sans text-sm font-normal shadow-sm select-text"
		onclick={(event) => event.stopPropagation()}
		onkeydown={(event) => {
			if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.target.form)
				event.target.blur();
		}}
	>
		{#if controls.social}
			<SocialEditor {ed} {node} {grid} />
		{:else if controls.text}
			<div class="flex flex-wrap items-center justify-center gap-1">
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
						edit({
							textAlign: x === 'start' ? 'left' : x === 'end' ? 'right' : 'center',
							verticalAlign: y
						})}
				/>
				<div class="min-w-24 flex-1">
					<SettingsTextSize
						max={(heading ? headings : textSizeClasses).length - 1}
						fallback={heading ? 1 : 0}
						bind:value={
							() => data.textSize as number | undefined, (value) => edit({ textSize: value })
						}
					/>
				</div>
			</div>
		{:else if controls.direct}
			<div class="grid min-w-0 gap-2 p-1">
				{#key ed.historyRevision}<CardFields {ed} {node} inline />{/key}
			</div>
		{:else if controls.link || controls.image}
			<div class="flex min-w-0 items-center gap-1">
				{#if controls.image}
					<input
						hidden
						type="file"
						aria-label="Replacement image"
						accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
						bind:this={file}
						onchange={(event) => replace(event.currentTarget.files?.[0])}
					/>
					<Button
						size="sm"
						variant="ghost"
						onclick={() => {
							if (file) {
								file.value = '';
								file.click();
							}
						}}
					>
						<Icon img={Image} size={16} />Replace
					</Button>
					<Input
						class={field}
						aria-label="Alt text"
						placeholder="Describe the image"
						value={String(data.alt ?? '')}
						oninput={(event) => edit({ alt: event.currentTarget.value })}
					/>
				{:else}
					<Input
						class={field}
						aria-label={button ? 'Button text' : 'Title'}
						placeholder={button ? 'Button text' : 'Link title'}
						maxlength={300}
						value={String(data[button ? 'text' : 'title'] ?? '')}
						oninput={(event) => edit({ [button ? 'text' : 'title']: event.currentTarget.value })}
					/>
				{/if}
			</div>
			<Input
				class={field}
				aria-label="URL"
				inputmode="url"
				autocomplete="off"
				autocapitalize="off"
				placeholder={controls.image ? 'Add a link (optional)' : 'example.com'}
				value={String(data.href ?? '')}
				oninput={() => (error = '')}
				onchange={(event) => url(event.currentTarget)}
			/>
		{/if}
		{#if sizes.length > 1}
			{@const cell = cellOf(node, ed.arrangement)}
			<div role="toolbar" aria-label="Card size" class="flex justify-center gap-1">
				{#each sizes as size (size.label)}<IconButton
						size="sm"
						label={size.label}
						aria-pressed={cell.width === size.width && cell.height === size.height}
						class="aria-pressed:text-accent-700 dark:aria-pressed:text-accent-300"
						onclick={() => ed.resize(node, size.width, size.height)}
					>
						<span
							class="rounded-[3px] bg-current"
							style:width="{size.w * 5}px"
							style:height="{size.h * 5}px"
						></span>
					</IconButton>{/each}
			</div>
		{/if}
		{#if controls.label}
			{#if label || addingLabel}
				<Input
					class={field}
					aria-label="Label"
					placeholder="Label"
					value={label}
					oninput={(event) =>
						type?.caption === 'title'
							? edit({ label: event.currentTarget.value })
							: ed.setLabel(node, event.currentTarget.value)}
					onfocus={() => (addingLabel = true)}
					onblur={() => (addingLabel = false)}
				/>
			{:else}
				<Button
					variant="ghost"
					size="sm"
					class="h-7 w-fit gap-1.5"
					onclick={() => {
						addingLabel = true;
						void tick().then(() =>
							container?.querySelector<HTMLInputElement>('input[aria-label=Label]')?.focus()
						);
					}}
				>
					<Icon img={Tag} size={14} />Add label
				</Button>
			{/if}
		{/if}
		{#if error}<p role="alert" class="px-2 text-sm text-red-600 dark:text-red-400">{error}</p>{/if}
	</div>
{/if}
