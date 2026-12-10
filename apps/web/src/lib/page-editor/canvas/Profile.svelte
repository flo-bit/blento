<script lang="ts">
	// The site's profile as the published page draws it (avatar, name, description), with the name
	// and the description edited in place. They are the site's (`site.name`, `site.description`);
	// empty means the Bluesky profile's, as the page shows it.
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
		'w-full min-w-0 resize-none rounded-sm border-0 bg-transparent p-0 outline-offset-4 outline-accent-600 focus:ring-0 focus-visible:outline-2 dark:outline-accent-400';
</script>

<div
	data-profile
	class={[
		'flex flex-col gap-4 px-8 pt-10',
		side ? 'items-start' : 'mx-auto max-w-lg @5xl/wrapper:max-w-4xl @5xl/wrapper:px-12'
	]}
>
	<Avatar
		src={avatar}
		class="profile-avatar border-base-400 dark:border-base-800 size-32 shrink-0 rounded-full border object-cover"
	/>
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
		placeholder={fallbackDescription || 'Description'}
		value={description}
		oninput={(event) => ed.setSiteText('description', event.currentTarget.value)}></textarea>
</div>
