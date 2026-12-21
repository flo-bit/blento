<script lang="ts">
	// The site's profile as the published page draws it (avatar, name, description), with the name
	// and the description edited in place. They are the site's (`site.name`, `site.description`);
	// empty means the Bluesky profile's, as the page shows it.
	import { Button, Icon } from '@atmo-dev/kit';
	import { Sparkles, Camera, Crop, ImagePlus, Pencil } from '@sketchyicons/svelte';
	import HeaderTools from './HeaderTools.svelte';
	import type { ProfileDetails } from '../ui/ProfileFields.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import InlineCrop from './InlineCrop.svelte';
	import { frameStyle, readFrame } from '#lib/page/image-frame.ts';
	import { pictureHidden } from '#lib/page/header.ts';
	import { cellStyle } from '#lib/page/safe.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let {
		ed,
		profile,
		side = false,
		separate = false,
		header
	}: {
		header?: import('#lib/page/header.ts').HeaderLayout;
		ed: EditorState;
		profile: ProfileDetails;
		side?: boolean;
		separate?: boolean;
	} = $props();

	const { avatar, onphoto, fallbackName, fallbackDescription } = $derived(profile);
	let photoButton = $state<HTMLButtonElement>();
	let photoOpen = $state(false);
	let cropping = $state(false);
	const image = () => photoButton?.querySelector('img') ?? null;
	function finish() {
		cropping = false;
		// Return focus after the crop dialog releases its focus trap.
		requestAnimationFrame(() => photoButton?.focus({ preventScroll: true }));
	}
	let site = $derived(ed.doc.site.value);
	const crop = $derived(frameStyle(readFrame(ed.profile?.style)));
	let name = $derived(typeof site.name === 'string' ? site.name : '');
	let description = $derived(typeof site.description === 'string' ? site.description : '');
	function updateName(input: HTMLTextAreaElement) {
		// A pasted or dropped name may span lines. Wrapping is visual only.
		if (input.value.includes('\n')) {
			const caret = input.selectionStart;
			input.value = input.value.replaceAll('\n', ' ');
			input.setSelectionRange(caret, caret);
		}
		ed.setSiteText('name', input.value);
	}
	const field =
		'w-full min-w-0 resize-none hover:bg-base-500/5 focus:bg-base-500/5 rounded-sm border-0 bg-transparent transition-colors p-0 outline-offset-4 outline-accent-600 focus:ring-0 focus-visible:outline-2 dark:outline-accent-400';
</script>

<div
	data-profile
	data-profile-editor={!ed.preview && !ed.contentOnly ? '' : undefined}
	class={[
		!ed.preview && !ed.contentOnly && 'relative',
		!header && ['flex flex-col gap-4 px-8 pt-10', side ? 'items-start' : '@5xl/wrapper:px-12']
	]}
>
	{#snippet picture()}
		{#if !ed.preview && !avatar && ed.did === 'did:example:atmo-guest'}
			<div
				class="profile-avatar bg-accent-100 text-accent-700 dark:bg-accent-950 dark:text-accent-300 font-hand grid size-28 place-items-center rounded-full text-5xl"
				aria-hidden="true"
			>
				{#if name.trim()}{Array.from(name.trim())[0].toUpperCase()}{:else}<Icon
						img={Sparkles}
						size={44}
					/>{/if}
			</div>
		{:else}
			{#key avatar}<Avatar
					src={avatar}
					style={cellStyle(crop ?? {})}
					class={[
						'profile-avatar shrink-0 rounded-full border object-cover [&>div]:size-full',
						ed.preview
							? 'border-base-400 dark:border-base-800 size-32'
							: 'border-base-300 dark:border-base-700 size-28',
						ed.preview && side && '@5xl/wrapper:size-44'
					]}
				/>{/key}
		{/if}
	{/snippet}
	{#if pictureHidden(ed.profile)}
		{#if !ed.preview}<button
				type="button"
				class="size-8 cursor-pointer rounded-full hover:bg-current/5"
				aria-label={avatar ? 'Show site picture' : 'Add site picture'}
				onclick={avatar ? () => ed.showPicture(ed.page, true) : onphoto}
			>
				<Icon img={Camera} size={16} />
			</button>{/if}
	{:else if ed.preview}{@render picture()}
	{:else}
		<button
			bind:this={photoButton}
			type="button"
			class="photo outline-accent-500 relative block w-fit shrink-0 cursor-pointer rounded-full outline-offset-4 focus-visible:outline-2"
			class:filled={!!avatar}
			aria-label={avatar ? 'Edit image' : 'Add site picture'}
			aria-haspopup={avatar ? 'dialog' : undefined}
			aria-expanded={avatar ? photoOpen : undefined}
			onclick={() => {
				if (avatar) photoOpen = !photoOpen;
				else onphoto();
			}}
		>
			{@render picture()}
			<span
				class="scrim pointer-events-none absolute inset-0 grid place-items-center rounded-full bg-black/20"
			>
				<span
					class="inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-zinc-950/85 px-2 font-sans text-xs font-medium whitespace-nowrap text-white shadow-sm ring-1 ring-white/30"
				>
					<Icon img={avatar ? Pencil : ImagePlus} size={14} />
					{#if header !== 'bar'}{avatar ? 'Edit image' : 'Add image'}{/if}
				</span>
			</span>
		</button>
		{#if avatar}
			<Sheet
				bind:open={photoOpen}
				anchor={photoButton}
				side="center"
				toggleAnchor
				title="Edit image"
				class="w-fit"
				onCloseAutoFocus={(event) => {
					if (cropping) event.preventDefault();
				}}
			>
				<div class="grid gap-1">
					<Button
						variant="ghost"
						class="justify-start"
						onclick={() => {
							photoOpen = false;
							onphoto();
						}}
					>
						<Icon img={ImagePlus} size={16} />Replace image
					</Button>
					{#if ed.profile && photoOpen && image()}
						<Button
							variant="ghost"
							class="justify-start"
							onclick={() => {
								photoOpen = false;
								cropping = true;
							}}
						>
							<Icon img={Crop} size={16} />Crop image
						</Button>
					{/if}
				</div>
			</Sheet>
			{#if cropping && ed.profile}
				<InlineCrop {ed} node={ed.profile} placement="avatar" layer={{ angle: 0, image, finish }} />
			{/if}
		{/if}
	{/if}
	{#if ed.preview}
		<h1 class="profile-name w-full text-4xl font-bold wrap-anywhere">{name || fallbackName}</h1>
		{#if (separate || header !== 'bar') && (description || fallbackDescription)}<p
				class="profile-description text-base-600 dark:text-base-400 wrap-anywhere whitespace-pre-wrap"
			>
				{description || fallbackDescription}
			</p>{/if}
	{:else}
		<textarea
			aria-label="Site name"
			rows="1"
			class={[
				field,
				header === 'center' && 'text-center',
				'profile-name field-sizing-content text-4xl font-bold wrap-anywhere placeholder:text-current placeholder:opacity-100'
			]}
			placeholder={fallbackName}
			value={name}
			onkeydown={(event) => {
				if (!event.isComposing && event.key === 'Enter') event.preventDefault();
			}}
			oninput={(event) => updateName(event.currentTarget)}></textarea>
		{#if separate || header !== 'bar'}<textarea
				aria-label="Description"
				rows="1"
				class={[
					field,
					header === 'center' && 'text-center',
					'profile-description text-base-600 dark:text-base-400 placeholder:text-base-500 field-sizing-content'
				]}
				placeholder={fallbackDescription || 'Write a short bio…'}
				value={description}
				oninput={(event) => ed.setSiteText('description', event.currentTarget.value)}
			></textarea>{/if}{/if}
	{#if !ed.preview && !ed.contentOnly}
		<div class={['profile-edit absolute z-10', header ? '-top-7 left-0' : 'top-1 right-6']}>
			<HeaderTools {ed} {profile} />
		</div>
	{/if}
</div>

<style>
	@media (hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) {
		.photo:not(:hover, :focus-visible) .scrim,
		[data-profile-editor]:not(:hover) .profile-edit:not(:focus-within) {
			opacity: 0;
			pointer-events: none;
		}
	}
	@media (any-pointer: coarse), (hover: none) {
		.photo.filled .scrim {
			background: transparent;
			align-items: end;
		}
		.photo.filled .scrim > span {
			transform: translateY(20%);
		}
	}
</style>
