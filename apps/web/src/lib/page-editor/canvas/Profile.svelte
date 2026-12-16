<script lang="ts">
	// The site's profile as the published page draws it (avatar, name, description), with the name
	// and the description edited in place. They are the site's (`site.name`, `site.description`);
	// empty means the Bluesky profile's, as the page shows it.
	import { Icon } from '@atmo-dev/kit';
	import { Sparkles, Camera } from '@sketchyicons/svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import InlineCrop from './InlineCrop.svelte';
	import { frameStyle, readFrame } from '#lib/page/image-frame.ts';
	import { pictureHidden } from '#lib/page/header.ts';
	import { cellStyle } from '#lib/page/safe.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let {
		ed,
		avatar,
		onphoto,
		fallbackName,
		fallbackDescription,
		side = false,
		separate = false,
		header
	}: {
		header?: import('#lib/page/header.ts').HeaderLayout;
		ed: EditorState;
		avatar?: string;
		onphoto: () => void;
		fallbackName: string;
		fallbackDescription: string;
		side?: boolean;
		separate?: boolean;
	} = $props();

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
	class={header
		? undefined
		: ['flex flex-col gap-4 px-8 pt-10', side ? 'items-start' : '@5xl/wrapper:px-12']}
>
	{#snippet picture()}
		{#if !avatar && ed.did === 'did:example:atmo-guest'}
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
					class="profile-avatar border-base-300 dark:border-base-700 size-28 shrink-0 rounded-full border object-cover [&>div]:size-full"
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
		<div class="relative w-fit shrink-0 rounded-full">
			<button
				type="button"
				class="group/photo outline-accent-500 relative block w-fit cursor-pointer rounded-full outline-offset-4 focus-visible:outline-2"
				aria-label="Change site picture"
				title="Change site picture"
				onclick={onphoto}
			>
				{@render picture()}
				<span
					class={[
						'text-base-800 ring-base-950/10 dark:bg-base-800 absolute right-0 bottom-0 grid size-8 place-items-center rounded-full bg-white shadow-md ring-1 transition-transform group-hover/photo:scale-110 dark:text-white dark:ring-white/20',
						header === 'bar' && 'translate-x-1/4 translate-y-1/4 scale-75'
					]}
				>
					<Icon img={Camera} size={16} />
				</span>
			</button>
			{#if avatar && ed.profile}{#key avatar}<InlineCrop
						{ed}
						node={ed.profile}
						placement="avatar"
					/>{/key}{/if}
		</div>
	{/if}
	{#if ed.preview}
		<h1 class="profile-name w-full text-4xl font-bold wrap-anywhere">{name || fallbackName}</h1>
		{#if (separate || header !== 'bar') && (description || fallbackDescription)}<p
				class="profile-description text-base-600 dark:text-base-400 whitespace-pre-wrap"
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
</div>
