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
{:else if settings.article && settings.look === 'editorial'}
	<div class="article-preview">
		<div class="article-inner">
			{#if settings.image}
				{#key settings.image}<img
						src={imageSrc(settings.image, host)}
						style={cellStyle(frameStyle(settings.imageFrame) ?? {})}
						alt=""
						onerror={(e) => e.currentTarget.setAttribute('hidden', '')}
					/>{/key}
			{/if}
			<div class="article-copy">
				{#if settings.domain}<span class="truncate text-xs opacity-75">{settings.domain}</span>{/if}
				<strong class="line-clamp-3 wrap-anywhere">
					{settings.title || settings.domain || settings.href}
				</strong>
				{#if settings.description}<p class="line-clamp-2 text-sm wrap-anywhere opacity-80">
						{settings.description}
					</p>{/if}
			</div>
		</div>
		{#if !isEditing && settings.href}<a
				class="absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-4"
				href={safeHref(settings.href)}
				target="_blank"
				rel="noopener noreferrer"
				use:qrOverlay={{ context: { title: settings.title } }}
			>
				<span class="sr-only">{settings.title || settings.href}</span>
			</a>{/if}
	</div>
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
	<div class="link-card relative isolate flex h-full flex-col justify-end p-4">
		<img
			class={['absolute inset-0 -z-10 size-full object-cover', crop && 'atmo-framed-image']}
			style={cellStyle(crop ?? {})}
			src={imageSrc(settings.image, host)}
			alt=""
		/>
		<div
			class="absolute inset-0 -z-10 bg-linear-to-t from-black/90 via-black/55 to-transparent"
		></div>
		<div class="link-host truncate text-xs font-medium text-white">
			{settings.domain}
		</div>
		<div class="link-title text-lg font-bold text-white!">
			{settings.title || settings.href}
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
		<div class="link-content">
			<div
				class="link-icon bg-base-100 border-base-300 accent:bg-accent-100/50 accent:border-accent-200 dark:border-base-800 dark:bg-base-900 mb-2 inline-flex size-8 items-center justify-center rounded-xl border"
			>
				{#if settings.favicon && !faviconHasError}
					<img
						class="size-6 rounded-md object-contain"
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
				{settings.title || settings.domain || settings.href}
			</div>
			{#if settings.domain && settings.title && settings.domain !== settings.title}
				<div class="link-host mt-1 truncate text-xs font-medium">{settings.domain}</div>
			{/if}
		</div>

		{#if settings.image}
			{@const crop = frameStyle(settings.imageFrame)}
			<div class="link-image mt-3 min-h-0 flex-1 overflow-hidden rounded-xl">
				<img
					class={['size-full object-cover', crop && 'atmo-framed-image']}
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
	.article-preview {
		container: article / size;
		height: 100%;
		position: relative;
	}
	.article-inner {
		height: 100%;
		display: flex;
		flex-direction: column;
	}
	.article-inner img {
		flex: 1;
		min-height: 0;
		width: 100%;
		object-fit: cover;
	}
	.article-copy {
		display: grid;
		align-content: center;
		min-width: 0;
		gap: 0.45rem;
		padding: clamp(0.65rem, 6cqmin, 1.75rem);
		margin-block: auto;
	}
	.article-copy strong {
		font-family: var(--theme-font-heading);
		font-size: clamp(1rem, min(6cqw, 12cqh), 2.65rem);
		line-height: 1.12;
		text-wrap: balance;
		letter-spacing: -0.02em;
	}
	.article-preview:has(a:hover) strong {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.12em;
	}
	@container article (aspect-ratio >= 1.25) and (width >= 16rem) {
		.article-inner {
			flex-direction: row;
		}
		.article-inner img {
			width: 44%;
			height: 100%;
			flex: none;
		}
	}
	@container article (height < 16rem) or (width < 15rem) {
		.article-copy p {
			display: none;
		}
	}
	@container article (height < 11rem) {
		.article-copy strong {
			line-clamp: 2;
			-webkit-line-clamp: 2;
		}
	}
	@container article (height < 9rem) {
		.article-copy span {
			display: none;
		}
	}
	.link-title {
		display: -webkit-box;
		line-clamp: 2;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-height: 1.18;
		overflow-wrap: anywhere;
	}

	.link-card > a > div {
		top: var(--link-inset, 0.75rem);
		right: var(--link-inset, 0.75rem);
		background: rgb(0 0 0 / 0.58);
		border: none;
	}
	.link-card:has(.link-content) > a > div {
		background: none;
		color: inherit;
	}
</style>
