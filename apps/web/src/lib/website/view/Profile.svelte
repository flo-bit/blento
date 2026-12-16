<script lang="ts">
	import { marked } from 'marked';
	import { sanitize } from '#lib/page/sanitize.ts';
	import type { WebsiteData } from '#lib/types.ts';
	import { getImage } from '#lib/helpers/images.ts';
	import { frameStyle, type ImageFrame } from '#lib/page/image-frame.ts';
	import { cellStyle } from '#lib/page/safe.ts';
	import { getDescription, getName, getProfilePosition } from '#lib/helpers/website.ts';
	import { page } from '$app/state';
	import { qrOverlay } from '#lib/components/qr/qrOverlay.svelte.ts';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import Pronouns from '../../components/Pronouns.svelte';

	let {
		data,
		href,
		imageFrame,
		hidePicture,
		header
	}: {
		header?: import('#lib/page/header.ts').HeaderLayout;
		data: WebsiteData;
		imageFrame?: ImageFrame;
		hidePicture?: boolean;
		/** Where the avatar links; the site's own address unless given. */
		href?: string;
	} = $props();

	const renderer = new marked.Renderer();
	renderer.link = ({ href, title, text }) =>
		`<a target="_blank" href="${href}" title="${title ?? ''}">${text}</a>`;

	const profileUrl = $derived.by(() => {
		if (href) return href;
		if (page.data.customDomain) return `${page.url.origin}/`;
		const pubUrl = data.publication?.url;
		if (
			pubUrl &&
			/^https?:\/\//.test(pubUrl) &&
			!/^https?:\/\/([^/]*\.)?blento\.app/i.test(pubUrl)
		) {
			return pubUrl;
		}
		if (page.data.canonicalUrl) return page.data.canonicalUrl as string;
		const handle = data.profile?.handle;
		const actor = handle && handle !== 'handle.invalid' ? handle : data.did;
		return `${page.url.origin}/${actor}`;
	});
	const profilePosition = $derived(getProfilePosition(data));
</script>

<!-- lg:fixed lg:h-screen lg:w-1/4 lg:max-w-none lg:px-12 lg:pt-24 xl:w-1/3 -->
<div
	class={header
		? 'contents'
		: [
				'mx-auto flex max-w-lg flex-col justify-between px-8',
				profilePosition === 'side'
					? '@5xl/wrapper:fixed @5xl/wrapper:h-screen @5xl/wrapper:w-1/4 @5xl/wrapper:max-w-none @5xl/wrapper:px-12'
					: '@5xl/wrapper:max-w-4xl @5xl/wrapper:px-12'
			]}
>
	<div
		data-profile={header ? true : undefined}
		class={header
			? undefined
			: [
					'flex flex-col gap-4 pt-10 pb-0',
					profilePosition === 'side' && '@5xl/wrapper:h-screen @5xl/wrapper:pt-12'
				]}
	>
		{#if !hidePicture}<a
				href={profileUrl}
				aria-label={getName(data)}
				class={header ? 'w-fit shrink-0' : 'w-fit'}
				use:qrOverlay={{
					context: {
						title: getName(data)
					}
				}}
			>
				<Avatar
					style={imageFrame ? cellStyle(frameStyle(imageFrame) ?? {}) : undefined}
					src={getImage(data.publication, data.did, 'icon') || data.profile.avatar}
					class={[
						'profile-avatar border-base-400 dark:border-base-800 size-32 shrink-0 rounded-full border object-cover',
						profilePosition === 'side' && '@5xl/wrapper:size-44'
					]}
				/>
			</a>{/if}

		<div class="profile-name text-4xl font-bold wrap-anywhere">
			{getName(data)}
		</div>

		{#if header !== 'bar'}
			{#if data.pronounsRecord?.value?.sets?.length}
				<Pronouns {data} />
			{/if}

			<div
				class={header
					? 'contents'
					: 'scrollbar -mx-4 grow overflow-x-hidden overflow-y-scroll px-4'}
			>
				<div
					class="profile-description text-base-600 dark:text-base-400 prose dark:prose-invert prose-a:text-accent-500 prose-a:no-underline wrap-anywhere whitespace-pre-wrap"
				>
					{@html sanitize(
						marked.parse(getDescription(data), {
							renderer
						}) as string
					)}
				</div>
			</div>
		{/if}
	</div>
</div>
