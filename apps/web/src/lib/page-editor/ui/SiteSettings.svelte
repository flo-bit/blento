<script lang="ts">
	import { Button, Icon, Input, Label } from '@atmo-dev/kit';
	import { Camera } from '@sketchyicons/svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import Look from './Look.svelte';
	let {
		ed,
		name,
		avatar,
		onphoto,
		onaddress
	}: {
		ed: EditorState;
		name: string;
		avatar?: string;
		onphoto: () => void;
		onaddress?: () => void;
	} = $props();
	const id = $props.id();
</script>

<div class="grid gap-5 px-1">
	<h2 class="text-base font-semibold max-md:hidden">Site settings</h2>
	<div class="flex items-end gap-3">
		<button
			type="button"
			class="focus-visible:outline-accent-500 relative shrink-0 cursor-pointer rounded-full outline-offset-2"
			aria-label="Choose site picture"
			onclick={onphoto}
		>
			{#key avatar}<Avatar
					src={avatar}
					fallback={name.slice(0, 1)}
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
				value={typeof ed.doc.site.value.name === 'string' ? ed.doc.site.value.name : ''}
				placeholder={name}
				oninput={(event) => ed.setSiteText('name', event.currentTarget.value)}
			/>
		</div>
	</div>
	{#if ed.doc.site.value.icon}<button
			type="button"
			class="text-base-600 dark:text-base-400 -mt-3 w-fit cursor-pointer text-xs hover:underline"
			onclick={() =>
				ed.edit((draft) => {
					delete draft.site.value.icon;
				})}
		>
			Remove site picture
		</button>{/if}
	{#if onaddress}<Button variant="secondary" size="sm" onclick={onaddress}>
			Page address
		</Button>{/if}
	<Look {ed} {avatar} {name} />
</div>
