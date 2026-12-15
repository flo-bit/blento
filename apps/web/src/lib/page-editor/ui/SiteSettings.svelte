<script lang="ts">
	import { Button, Icon, Input, Label, Tabs } from '@atmo-dev/kit';
	import { Camera, Globe } from '@sketchyicons/svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import Look from './Look.svelte';
	import DefaultLooks from './DefaultLooks.svelte';
	import ThemeDetails from './ThemeDetails.svelte';
	import { PUBLIC_DOMAIN } from '$app/env/public';
	import { layoutCode } from '../../page/layout-link.ts';
	import { shareLayout } from '../layout-link.ts';
	import { trialEnabled } from '../trial-enabled.ts';
	let {
		ed,
		name,
		avatar,
		favicon,
		openGraphImage,
		chooseImage,
		preparing,
		pictureError,
		onphoto,
		onaddress
	}: {
		ed: EditorState;
		name: string;
		avatar?: string;
		favicon?: string;
		openGraphImage?: string;
		chooseImage: (key: 'favicon' | 'openGraphImage') => void;
		preparing: boolean;
		pictureError: string;
		onphoto: () => void;
		onaddress?: () => void;
	} = $props();
	const id = $props.id();
	const tabs = [
		{ value: 'theme', label: 'Themes' },
		{ value: 'colors', label: 'Colors' },
		{ value: 'details', label: 'Fonts & corners' },
		{ value: 'sharing', label: 'Icons & sharing' }
	];
	let activeTab = $state('theme');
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
			onclick={() => ed.setSitePicture()}
		>
			Remove site picture
		</button>{/if}
	{#if onaddress}<Button variant="secondary" size="sm" onclick={onaddress}>
			<Icon img={Globe} size={16} />Domains
		</Button>{/if}
	{#if pictureError}<p role="alert" class="text-sm">{pictureError}</p>{/if}
	<details class="min-w-0 text-sm">
		<summary class="cursor-pointer font-medium">Default looks</summary>
		<DefaultLooks {ed} />
	</details>
	<Tabs
		items={tabs}
		label="Appearance"
		bind:value={activeTab}
		class="[&_[role=tab]]:grow [&_[role=tab]]:px-1 max-sm:[&_[role=tab]]:text-xs [&_[role=tablist]]:w-full max-sm:[&_[role=tablist]]:grid max-sm:[&_[role=tablist]]:grid-cols-2"
	>
		{#snippet children(tab)}
			{#if tab === activeTab}
				{#if tab === 'sharing'}
					<div class="grid gap-6">
						{#each ['favicon', 'openGraphImage'] as key (key)}
							{@const icon = key === 'favicon'}
							{@const custom = icon ? favicon : openGraphImage}
							{@const title = icon ? 'Favicon' : 'Open Graph image'}
							<div class="flex flex-wrap items-center gap-3 sm:gap-5">
								<div
									class={[
										'bg-base-100 dark:bg-base-800 grid aspect-[1.91] w-full place-items-center overflow-hidden rounded-xl sm:w-44',
										icon && 'max-sm:max-h-16'
									]}
								>
									{#if icon}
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
									{:else if custom}
										<img
											class="size-full min-h-0 object-cover"
											src={custom}
											alt="Open Graph preview"
										/>
									{:else}
										<span class="text-base-600 dark:text-base-400 text-xs">Site screenshot</span>
									{/if}
								</div>
								<div class="min-w-0 flex-1 text-sm">
									<h3 class="font-semibold">{title}</h3>
									<p class="text-base-600 dark:text-base-400 mt-1 text-xs">
										{icon
											? 'Browser tab. Use a square image.'
											: 'Link previews. 1200 × 630 works best.'}
									</p>
									<div class="mt-2 flex flex-wrap items-center gap-2">
										<Button
											variant="secondary"
											size="sm"
											disabled={preparing}
											aria-label={`Choose ${title}`}
											onclick={() => chooseImage(icon ? 'favicon' : 'openGraphImage')}
										>
											{custom ? 'Replace' : 'Upload'}
										</Button>
										{#if custom}<Button
												size="sm"
												variant="ghost"
												disabled={preparing}
												onclick={() => ed.setSharingImage(icon ? 'favicon' : 'openGraphImage')}
											>
												{icon ? 'Use profile picture' : 'Use screenshot'}
											</Button>{/if}
									</div>
								</div>
							</div>
						{/each}
					</div>
				{:else if tab === 'details'}
					<ThemeDetails {ed} />
				{:else}
					<Look {ed} {avatar} {name} colors={tab === 'colors'} />
				{/if}
			{/if}
		{/snippet}
	</Tabs>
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
