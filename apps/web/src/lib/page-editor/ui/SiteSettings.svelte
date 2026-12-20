<script lang="ts">
	import { Button, Icon, Input } from '@atmo-dev/kit';
	import { Globe } from '@sketchyicons/svelte';
	import ProfileFields, { type ProfileDetails } from './ProfileFields.svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import DefaultLooks from './DefaultLooks.svelte';
	import ShareCards from './ShareCards.svelte';
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import { layoutCode } from '../../page/layout-link.ts';
	import { shareLayout } from '../layout-link.ts';
	import { trialEnabled } from '../trial-enabled.ts';
	let {
		ed,
		name,
		profile,
		favicon,
		openGraphImage,
		chooseImage,
		preparing,
		pictureError,
		onaddress,
		owner = false
	}: {
		ed: EditorState;
		name: string;
		profile: ProfileDetails;
		favicon?: string;
		openGraphImage?: string;
		chooseImage: (key: 'favicon' | 'openGraphImage') => void;
		preparing: boolean;
		pictureError: string;
		onaddress?: () => void;
		/** Signed in as the site's owner: generated previews can be drawn. */
		owner?: boolean;
	} = $props();
	const avatar = $derived(profile.avatar);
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

<div class="grid min-w-0 grid-cols-1 gap-5 px-1">
	<ProfileFields {ed} {profile} />
	{#if onaddress}<Button variant="secondary" size="sm" onclick={onaddress}>
			<Icon img={Globe} size={16} />Domains
		</Button>{/if}
	{#if pictureError}<p role="alert" class="text-sm">{pictureError}</p>{/if}
	<details class="min-w-0 text-sm">
		<summary class="cursor-pointer font-medium">Default looks</summary>
		<DefaultLooks {ed} />
	</details>
	<div class="grid gap-6">
		<div class="flex flex-wrap items-center gap-3 sm:gap-5">
			<div
				class="bg-base-100 dark:bg-base-800 grid aspect-[1.91] w-full place-items-center overflow-hidden rounded-xl max-sm:max-h-16 sm:w-44"
			>
				<div
					class="dark:bg-base-900 flex max-w-[85%] items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs shadow-sm"
				>
					{#if favicon || avatar}<img
							src={favicon || avatar}
							class="size-5 shrink-0 rounded-sm object-contain"
							alt="Favicon preview"
						/>{:else}<span class="font-semibold">{name.slice(0, 1)}</span>{/if}
					<span class="truncate">{name}</span>
				</div>
			</div>
			<div class="min-w-0 flex-1 text-sm">
				<h3 class="font-semibold">Favicon</h3>
				<p class="text-base-600 dark:text-base-400 mt-1 text-xs">
					Browser tab. Use a square image.
				</p>
				<div class="mt-2 flex flex-wrap items-center gap-2">
					<Button
						variant="secondary"
						size="sm"
						disabled={preparing}
						aria-label="Choose Favicon"
						onclick={() => chooseImage('favicon')}
					>
						{favicon ? 'Replace' : 'Upload'}
					</Button>
					{#if favicon}<Button
							size="sm"
							variant="ghost"
							disabled={preparing}
							onclick={() => ed.setSharingImage('favicon')}
						>
							Use profile picture
						</Button>{/if}
				</div>
			</div>
		</div>
		<div class="grid gap-3 text-sm">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h3 class="font-semibold">Link preview</h3>
				<div class="flex flex-wrap items-center gap-2">
					<Button
						variant="secondary"
						size="sm"
						disabled={preparing}
						aria-label="Choose Open Graph image"
						onclick={() => chooseImage('openGraphImage')}
					>
						{openGraphImage ? 'Replace image' : 'Upload image'}
					</Button>
					{#if openGraphImage}<Button
							size="sm"
							variant="ghost"
							disabled={preparing}
							onclick={() => ed.setSharingImage('openGraphImage')}
						>
							Use a layout
						</Button>{/if}
				</div>
			</div>
			{#if openGraphImage}
				<img
					class="aspect-[1.91] w-full rounded-xl object-cover"
					src={openGraphImage}
					alt="Open Graph preview"
				/>
			{:else if owner}
				<ShareCards {ed} />
			{:else}
				<p class="text-base-600 dark:text-base-400 text-xs">
					Published sites get a preview made from their page. Upload an image to use your own.
				</p>
			{/if}
		</div>
	</div>
	{#if trialEnabled && !ed.projects}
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
