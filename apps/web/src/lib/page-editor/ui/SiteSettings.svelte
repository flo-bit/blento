<script lang="ts">
	import { Button, Icon, Input, Label } from '@atmo-dev/kit';
	import { Camera } from '@sketchyicons/svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import Look from './Look.svelte';
	import ThemeDetails from './ThemeDetails.svelte';
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import { layoutCode } from '../../page/layout-link.ts';
	import { shareLayout } from '../layout-link.ts';
	import { trialEnabled } from '../trial-enabled.ts';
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
	let sharing = $state(false);
	const enabled = $derived(
		(ed.page.value.theme as { shareLayout?: unknown } | undefined)?.shareLayout === true
	);
	const code = $derived(
		sharing
			? layoutCode(ed.sections, { ...ed.doc.site.value.theme, ...ed.page.value.theme })
			: undefined
	);
	const link = $derived(code ? `${PUBLIC_DOMAIN}/edit/try#layout=${code}` : '');
	let fallback = $state('');
	async function copy() {
		const url = link;
		try {
			await navigator.clipboard.writeText(url);
			ed.say('Layout link copied.');
		} catch {
			fallback = url;
		}
	}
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
	<ThemeDetails {ed} />
	{#if trialEnabled}
		<details bind:open={sharing} class="text-sm">
			<summary class="cursor-pointer font-medium">Share this page’s layout</summary>
			<div class="mt-3 grid gap-3">
				<p class="text-base-600 dark:text-base-400 text-xs">
					Give someone a blank copy of this design. No writing, links, photos or profile details.
				</p>
				{#if code}<Button size="sm" variant="secondary" onclick={copy}>Copy layout link</Button>
					{#if fallback === link}<Input
							aria-label="Layout link"
							readonly
							value={link}
							onfocus={(e) => e.currentTarget.select()}
						/>{/if}
				{:else}<p class="text-xs">Try a shorter page with at least one visible section.</p>{/if}
				{#if code || enabled}<label class="flex items-start gap-2 text-xs">
						<input
							type="checkbox"
							checked={enabled}
							onchange={(event) => shareLayout(ed, event.currentTarget.checked)}
						/>Show “Use this layout” on this published page
					</label>{/if}
			</div>
		</details>
	{/if}
</div>
