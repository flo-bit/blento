<script lang="ts">
	// The site's profile as the published page draws it (avatar, name, description), with the name
	// and the description edited in place. They are the site's (`site.name`, `site.description`);
	// empty means the Bluesky profile's, as the page shows it.
	import { Icon } from '@atmo-dev/kit';
	import { Sparkles } from '@sketchyicons/svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import type { EditorState } from '../editor.svelte.ts';

	let {
		ed,
		avatar,
		fallbackName,
		fallbackDescription,
		side = false
	}: {
		ed: EditorState;
		avatar?: string;
		fallbackName: string;
		fallbackDescription: string;
		side?: boolean;
	} = $props();

	let site = $derived(ed.doc.site.value);
	let name = $derived(typeof site.name === 'string' ? site.name : '');
	let description = $derived(typeof site.description === 'string' ? site.description : '');
	const field =
		'w-full min-w-0 resize-none hover:bg-base-500/5 focus:bg-base-500/5 rounded-sm border-0 bg-transparent transition-colors p-0 outline-offset-4 outline-accent-600 focus:ring-0 focus-visible:outline-2 dark:outline-accent-400';
</script>

<div
	data-profile
	class={[
		'flex flex-col gap-4 px-8 pt-10',
		side ? 'items-start' : 'mx-auto max-w-lg @5xl/wrapper:max-w-4xl @5xl/wrapper:px-12'
	]}
>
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
		<Avatar
			src={avatar}
			class="profile-avatar border-base-400 dark:border-base-800 size-32 shrink-0 rounded-full border object-cover"
		/>
	{/if}
	{#if ed.preview}
		<h1 class="profile-name text-4xl font-bold break-words">{name || fallbackName}</h1>
		{#if description || fallbackDescription}<p
				class="profile-description text-base-600 dark:text-base-400 whitespace-pre-wrap"
			>
				{description || fallbackDescription}
			</p>{/if}
	{:else}
		<input
			aria-label="Site name"
			class={[
				field,
				'profile-name text-4xl font-bold placeholder:text-current placeholder:opacity-100'
			]}
			placeholder={fallbackName}
			value={name}
			oninput={(event) => ed.setSiteText('name', event.currentTarget.value)}
		/>
		<textarea
			aria-label="Description"
			rows="1"
			class={[
				field,
				'profile-description text-base-600 dark:text-base-400 placeholder:text-base-500 field-sizing-content'
			]}
			placeholder={fallbackDescription || 'Write a short bio…'}
			value={description}
			oninput={(event) => ed.setSiteText('description', event.currentTarget.value)}></textarea>{/if}
</div>
