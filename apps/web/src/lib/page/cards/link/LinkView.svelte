<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, noAction, type CardData } from '../../context.ts';
	import { frameStyle } from '../../image-frame.ts';
	import { cellStyle, imageSrc, safeHref } from '../../safe.ts';

	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const qrOverlay = host.qr ?? noAction;
	const settings = $derived(data?.settings ?? {});

	let faviconHasError = $state(false);
</script>

{#if ['tangled', 'tickets', 'commits'].includes(settings.look) && /^https:\/\/tangled\.(org|sh)\//i.test(settings.href)}
	{#await import('../tangled/TangledLink.svelte')}
		<a href={safeHref(settings.href)} class="block p-3 wrap-anywhere">
			{settings.title || settings.href}
		</a>
	{:then module}
		<module.default url={settings.href} look={settings.look} editing={isEditing} />
	{/await}
{:else if ['editorial', 'minimal', 'icon'].includes(settings.look)}
	<div
		class="flex h-full flex-col items-center justify-center gap-2 overflow-hidden p-3 text-center"
		style="container-type:size"
	>
		{#if settings.look === 'editorial' && settings.image}
			<img
				class="min-h-0 w-full flex-1 rounded-xl object-cover"
				style={cellStyle(frameStyle(settings.imageFrame) ?? {})}
				src={imageSrc(settings.image, host)}
				alt=""
			/>
		{:else if settings.look === 'icon' && settings.favicon && !faviconHasError}
			<img
				class="size-[min(55cqw,55cqh)] object-contain"
				src={imageSrc(settings.favicon, host)}
				onerror={() => (faviconHasError = true)}
				alt=""
			/>
		{/if}
		<strong class="line-clamp-2 text-[clamp(1rem,7cqw,2rem)] leading-tight wrap-anywhere">
			{settings.title || settings.domain || settings.href}
		</strong>
		{#if settings.domain && settings.title && settings.look !== 'icon'}<span
				class="max-w-full truncate text-xs opacity-70"
			>
				{settings.domain}
			</span>{/if}
		{#if !isEditing && settings.href}<a
				class="absolute inset-0"
				href={safeHref(settings.href)}
				target="_blank"
				rel="noopener noreferrer"
				use:qrOverlay={{ context: { title: settings.title } }}
			>
				<span class="sr-only">{settings.title || settings.href}</span>
			</a>{/if}
	</div>
{:else if settings.showBackgroundImage && settings.image}
	{@const crop = frameStyle(settings.imageFrame)}
	<div class="link-card relative flex h-full flex-col justify-end p-4">
		<img
			class={['absolute inset-0 -z-10 size-full object-cover', crop && 'atmo-framed-image']}
			style={cellStyle(crop ?? {})}
			src={imageSrc(settings.image, host)}
			alt=""
		/>
		<div
			class="from-base-50/90 via-base-50/40 dark:from-base-950/90 dark:via-base-950/40 absolute inset-0 -z-10 bg-linear-to-t to-transparent"
		></div>
		<div class="link-host text-accent-600 dark:text-accent-400 text-xs font-semibold">
			{settings.domain}
		</div>
		<div class="link-title text-base-900 dark:text-base-50 text-lg font-bold">
			{settings.title}
		</div>
		{#if settings.href && !isEditing}
			<a
				href={safeHref(settings.href)}
				class="absolute inset-0 h-full w-full"
				target="_blank"
				rel="noopener noreferrer"
				use:qrOverlay={{
					context: {
						title: settings.title
					}
				}}
			>
				<span class="sr-only">
					{settings.hrefText ?? 'Learn more'}
				</span>

				<div
					class="bg-base-800/30 border-base-900/30 absolute top-2 right-2 rounded-full border p-1 text-white opacity-50 backdrop-blur-lg group-focus-within:opacity-100 group-hover:opacity-100"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="2.5"
						stroke="currentColor"
						class="size-4"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="m4.5 19.5 15-15m0 0H8.25m11.25 0v11.25"
						/>
					</svg>
				</div>
			</a>
		{/if}
	</div>
{:else}
	<div class="link-card flex h-full flex-col p-4">
		<div class="link-content min-h-0">
			<div
				class="link-icon bg-base-100 border-base-300 accent:bg-accent-100/50 accent:border-accent-200 dark:border-base-800 dark:bg-base-900 mb-2 inline-flex size-8 items-center justify-center rounded-xl border"
			>
				{#if settings.favicon && !faviconHasError}
					<img
						class="size-6 rounded-lg object-cover"
						onerror={() => (faviconHasError = true)}
						src={imageSrc(settings.favicon, host)}
						alt=""
					/>
				{:else}
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="1.5"
						stroke="currentColor"
						class="size-4"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244"
						/>
					</svg>
				{/if}
			</div>
			<div class="link-title text-base-900 dark:text-base-50 text-lg font-bold">
				{settings.title}
			</div>
			<!-- <div class="text-base-800 dark:text-base-100 mt-2 text-xs">{settings.description}</div> -->
			<div
				class="link-host text-accent-600 accent:text-accent-950 dark:text-accent-400 mt-2 text-xs font-semibold"
			>
				{settings.domain}
			</div>
		</div>

		{#if settings.image}
			{@const crop = frameStyle(settings.imageFrame)}
			<div class="link-preview-wrap link-image mt-auto mb-2 shrink-0 overflow-hidden rounded-xl">
				<img
					class={[
						'link-preview aspect-2/1 w-full object-cover opacity-100 transition-opacity duration-100 starting:opacity-0',
						crop && 'atmo-framed-image'
					]}
					style={cellStyle(crop ?? {})}
					src={imageSrc(settings.image, host)}
					alt=""
				/>
			</div>
		{/if}
		{#if settings.href && !isEditing}
			<a
				href={safeHref(settings.href)}
				class="absolute inset-0 h-full w-full"
				target="_blank"
				rel="noopener noreferrer"
				use:qrOverlay={{
					context: {
						title: settings.title
					}
				}}
			>
				<span class="sr-only">
					{settings.hrefText ?? 'Learn more'}
				</span>

				<div
					class="bg-base-800/30 border-base-900/30 absolute top-2 right-2 rounded-full border p-1 text-white opacity-50 backdrop-blur-lg group-focus-within:opacity-100 group-hover:opacity-100"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="2.5"
						stroke="currentColor"
						class="size-4"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="m4.5 19.5 15-15m0 0H8.25m11.25 0v11.25"
						/>
					</svg>
				</div>
			</a>
		{/if}
	</div>
{/if}

<style>
	.link-title {
		display: -webkit-box;
		line-clamp: 2;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
	}

	.link-preview {
		display: none;
		width: 100%;
		object-fit: cover;
	}

	.link-preview-wrap {
		display: none;
		padding-top: 1rem;
	}

	@container card (height >= 18rem) {
		.link-title {
			display: block;
			line-clamp: unset;
			overflow: visible;
			-webkit-line-clamp: unset;
		}

		.link-preview-wrap,
		.link-preview {
			display: block;
		}
	}

	@container card (height >= 18rem) and (height < 22rem) {
		.link-content {
			padding-bottom: 1rem;
		}

		.link-preview-wrap {
			padding-top: 0;
		}

		.link-preview {
			aspect-ratio: 2.6 / 1;
			max-height: 4.5rem;
		}
	}

	@container card (height >= 22rem) {
		.link-content {
			padding-bottom: 0.5rem;
		}

		.link-preview-wrap {
			padding-top: 0;
		}

		.link-preview {
			aspect-ratio: 2 / 1;
			max-height: none;
		}
	}
</style>
