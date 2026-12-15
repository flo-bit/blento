<script lang="ts">
	import { Button, Icon, Input } from '@atmo-dev/kit';
	import { Link, Image } from '@sketchyicons/svelte';
	import { appLinkUri, toUri, type PageNode } from '@atmo-dev/kit/page';
	import LinkImage from '../ui/LinkImage.svelte';
	import { buttonAddress } from '../button-address.ts';
	import { getPageHost } from '#lib/page/context.ts';
	import { cellStyle, imageSrc } from '#lib/page/safe.ts';
	import { frameStyle, readFrame } from '#lib/page/image-frame.ts';
	import ButtonLabel from '#lib/page/cards/button/ButtonLabel.svelte';
	import SiteButton from '#lib/page/cards/button/SiteButton.svelte';
	import { buttonLook } from '#lib/page/cards/button/looks.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import Sheet from '../ui/Sheet.svelte';
	import EditLine from './EditLine.svelte';
	import InlineCrop from './InlineCrop.svelte';

	let {
		ed,
		node,
		row,
		button,
		look
	}: { ed: EditorState; node: PageNode; row: boolean; button: boolean; look?: unknown } = $props();
	const action = $derived(button ? buttonLook(look) : undefined);
	const host = getPageHost();
	let data = $derived(ed.settingsOf(node));
	let title = $derived(String(data[button ? 'text' : 'title'] ?? ''));
	let href = $derived(String(data.href ?? ''));
	let domain = $derived(String(data.domain || href));
	let background = $derived(!row && !!data.showBackgroundImage && !!data.image);
	let icon = $derived(imageSrc(data.favicon, host));
	let file = $state<LinkImage>();
	let canUpload = $derived(ed.typeOf(node)?.type === 'link' && !data.showBackgroundImage);
	let anchor = $state<HTMLButtonElement>();
	let editing = $state(false);
	let address = $state('');
	let error = $state('');
	let selected = $derived(ed.selected === node.id);
	function select() {
		ed.select(node.id);
	}
	function patch(fields: Record<string, unknown>) {
		const current = ed.find(node.id)?.node;
		if (current) return ed.editCard(current, { ...ed.settingsOf(current), ...fields });
	}
	function change(fields: Record<string, unknown>) {
		const message = patch(fields);
		if (message) ed.say(message);
	}
	function apply() {
		const next = button ? buttonAddress(address) : (toUri(address) ?? appLinkUri(address));
		error = !next ? 'Enter a valid address.' : next === href ? '' : (patch({ href: next }) ?? '');
		return !error;
	}
	$effect(() => {
		if (!selected || ed.settingsOpen) editing = false;
	});
</script>

{#snippet destination(compact: boolean)}
	<button
		type="button"
		bind:this={anchor}
		aria-label="Change URL"
		title={href}
		class={compact
			? [
					'card-action absolute right-3',
					row ? 'top-1/2 -translate-y-1/2' : 'bottom-3',
					!selected && 'on-hover'
				]
			: 'link-host text-accent-600 accent:text-accent-950 dark:text-accent-400 max-w-full cursor-pointer truncate text-left text-xs font-semibold hover:underline'}
		aria-expanded={editing}
		onclick={(event) => {
			event.stopPropagation();
			select();
			address = href;
			error = '';
			editing = !editing;
		}}
	>
		{#if compact}<Icon img={Link} size={16} />{:else}{domain}{/if}
	</button>
{/snippet}

{#snippet favicon()}
	{#if canUpload}
		<LinkImage {ed} {node} icon bind:this={file} />
		<button
			type="button"
			aria-label="Change link icon"
			title="Change link icon"
			class={[
				'link-icon hover:outline-accent-500 inline-grid size-8 shrink-0 cursor-pointer place-items-center rounded-xl border hover:outline-2',
				row && !icon && 'card-action absolute top-1/2 right-12 -translate-y-1/2',
				row && !icon && !selected && 'on-hover'
			]}
			onclick={(event) => {
				event.stopPropagation();
				select();
				file?.pick();
			}}
		>
			{#if icon}<img src={icon} alt="" class="size-6 rounded-lg object-cover" />{:else}<Icon
					img={row ? Image : Link}
					size={16}
				/>{/if}
		</button>
	{/if}
{/snippet}

{#snippet line()}
	<EditLine
		value={title}
		wrap
		label={button ? 'Button text' : 'Title'}
		placeholder={button ? 'Button text' : domain}
		class={action
			? 'max-w-full [text-align:inherit] [letter-spacing:inherit] wrap-anywhere [text-transform:inherit] [font:inherit]'
			: button
				? row
					? 'max-w-full text-center [font-size:inherit] [line-height:inherit] wrap-anywhere'
					: 'max-w-full text-center [font-size:inherit] leading-tight wrap-anywhere'
				: [
						'block w-full text-left font-semibold wrap-anywhere',
						!row && 'link-title line-clamp-2 text-lg font-bold'
					]
						.filter(Boolean)
						.join(' ')}
		onstart={select}
		onchange={(value) =>
			change({ [button ? 'text' : 'title']: value || (data.showBackgroundImage ? domain : '') })}
	/>
{/snippet}

{#if button}
	<div class={row ? 'relative w-full' : 'size-full'}>
		{#if action}
			<SiteButton look={action} settings={data} {row}>{@render line()}</SiteButton>
		{:else}
			<ButtonLabel
				settings={{ ...data, look }}
				{row}
				transparent={node.style?.surface === 'transparent'}
			>
				{@render line()}
			</ButtonLabel>
		{/if}
		{#if !action || !ed.settingsOpen}{@render destination(true)}{/if}
	</div>
{:else if row}
	<div class="row-card rounded-card relative flex items-center gap-3 px-5 py-4">
		{@render favicon()}
		<div class="min-w-0 flex-1">
			{@render line()}
			{#if data.description}<EditLine
					wrap
					label="Description"
					value={String(data.description)}
					class="block w-full text-left text-sm wrap-anywhere opacity-70"
					onstart={select}
					onchange={(description) => change({ description })}
				/>{/if}
		</div>
		{@render destination(true)}
	</div>
{:else}
	<div
		class={[
			'link-card link-content relative flex h-full flex-col items-start gap-2 p-4',
			background && 'with-background justify-end'
		]}
	>
		{#if background}
			<img
				class="atmo-framed-image absolute inset-0 -z-10 size-full object-cover"
				style={cellStyle(frameStyle(readFrame(node.style)) ?? {})}
				src={imageSrc(data.image, host)}
				alt=""
			/>
			<div
				class="from-base-50/90 via-base-50/40 dark:from-base-950/90 dark:via-base-950/40 absolute inset-0 -z-10 bg-linear-to-t to-transparent"
			></div>
		{/if}
		{@render favicon()}
		{#if background}
			{@render destination(false)}
			<InlineCrop {ed} {node} placement="background" />
		{/if}
		{@render line()}
		{#if !background}
			{@render destination(false)}
			{#if data.image}
				{@const crop = frameStyle(readFrame(node.style))}
				<div
					class="link-image relative mt-auto hidden min-h-0 w-full shrink-0 overflow-hidden rounded-xl"
				>
					<img
						class={['size-full object-cover', crop && 'atmo-framed-image']}
						style={cellStyle(crop ?? {})}
						src={imageSrc(data.image, host)}
						alt=""
					/>
					<InlineCrop {ed} {node} placement="preview" />
				</div>
			{/if}
		{/if}
	</div>
{/if}
{#if selected && !ed.settingsOpen}
	<Sheet title="Change URL" {anchor} toggleAnchor bind:open={editing}>
		<form
			onsubmit={(event) => {
				event.preventDefault();
				if (apply()) editing = false;
			}}
		>
			<Input
				aria-label="URL"
				inputmode={button ? 'text' : 'url'}
				autocomplete="off"
				autocapitalize="off"
				bind:value={address}
				oninput={() => (error = '')}
				onchange={apply}
			/>
			{#if button}<p class="mt-2 text-xs">URL, email or phone (+ country code)</p>{/if}
			{#if error}<p role="alert" class="mt-2 text-sm text-red-600 dark:text-red-400">
					{error}
				</p>{/if}
		</form>
		{#if row && icon}<Button
				class="mt-2"
				size="sm"
				variant="ghost"
				onclick={() => change({ favicon: undefined })}
			>
				Remove link icon
			</Button>{/if}
	</Sheet>
{/if}

<style>
	/* A two-line title pushes the URL up beside the crop button in short cells. */
	@container card (height < 9rem) {
		.with-background .link-host {
			max-width: calc(100% - 2rem);
		}
	}
	@container card (height >= 18rem) {
		.link-image {
			display: block;
			aspect-ratio: 2;
		}
	}
	@container card (height >= 18rem) and (height < 22rem) {
		.link-image {
			aspect-ratio: 2.6;
			max-height: 4.5rem;
		}
	}
</style>
