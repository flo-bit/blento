<script module lang="ts">
	export type ProfileDetails = {
		avatar?: string;
		onphoto: () => void;
		fallbackName: string;
		fallbackDescription: string;
	};
</script>

<script lang="ts">
	import { Icon, Input, Label, Textarea } from '@atmo-dev/kit';
	import { Camera } from '@sketchyicons/svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import type { EditorState } from '../editor.svelte.ts';

	let {
		ed,
		profile,
		description = false
	}: { ed: EditorState; profile: ProfileDetails; description?: boolean } = $props();
	const id = $props.id();
	const site = $derived(ed.doc.site.value);
	const name = $derived(typeof site.name === 'string' ? site.name : '');
</script>

<div class="grid gap-3">
	<div class="flex items-end gap-3">
		<button
			type="button"
			class="focus-visible:outline-accent-500 relative shrink-0 cursor-pointer rounded-full outline-offset-2"
			aria-label="Choose site picture"
			onclick={profile.onphoto}
		>
			{#key profile.avatar}<Avatar
					src={profile.avatar}
					fallback={(name || profile.fallbackName).slice(0, 1)}
					class="size-12 [&>div]:size-full"
				/>{/key}
			<span class="dark:bg-base-700 absolute -right-1 bottom-0 rounded-full bg-white p-1 shadow">
				<Icon img={Camera} size={12} />
			</span>
		</button>
		<div class="grid min-w-0 flex-1 gap-1.5">
			<Label for="{id}-name">Site name</Label>
			<Input
				id="{id}-name"
				value={name}
				placeholder={profile.fallbackName}
				oninput={(event) => ed.setSiteText('name', event.currentTarget.value)}
			/>
		</div>
	</div>
	{#if site.icon}<button
			type="button"
			class="text-base-600 dark:text-base-400 w-fit cursor-pointer text-xs hover:underline"
			onclick={() => ed.setSitePicture()}
		>
			Remove site picture
		</button>{/if}
	{#if description}
		<div class="grid gap-1.5">
			<Label for="{id}-bio">Description</Label>
			<Textarea
				id="{id}-bio"
				rows={3}
				class="min-h-20"
				value={typeof site.description === 'string' ? site.description : ''}
				placeholder={profile.fallbackDescription || 'Write a short bio…'}
				oninput={(event) => ed.setSiteText('description', event.currentTarget.value)}
			/>
		</div>
	{/if}
</div>
