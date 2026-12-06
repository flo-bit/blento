<script lang="ts">
	import {
		ActorSearchField,
		Button,
		PalettePicker,
		accentColors,
		baseColors,
		createActorSearch
	} from '@atmo-dev/kit';
	import type { AccentColor, BaseColor } from '@atmo-dev/kit';
	import { innerWidth } from 'svelte/reactivity/window';
	import { login, user } from '#lib/atproto/auth.svelte.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
	import { BSKY_API_URL } from '#lib/atproto/settings.ts';
	import { BRAND } from '#lib/brand.ts';
	import EditableGrid from '#lib/layout/EditableGrid.svelte';
	import Head from '#lib/website/view/Head.svelte';
	import HomeCard from './HomeCard.svelte';
	import HomeDraw from './HomeDraw.svelte';
	import HomePostView from './HomePost.svelte';
	import { homeCards, shuffle } from './layout';
	import { loadVisitor, type HomePost, type HomeProfile } from './post';
	import type { HomeData } from './server';

	let { data }: { data: HomeData } = $props();

	let items = $state(homeCards());
	let isMobile = $derived((innerWidth.current ?? 1000) < 1024);

	// A drag ends with a click on whatever was under the pointer: swallow that one.
	let dragged = false;
	function afterDrag() {
		dragged = true;
		setTimeout(() => (dragged = false));
	}

	// Signed in: straight to their own page.
	const own = $derived.by(() => {
		if (!user.isLoggedIn) return;
		const handle = user.profile?.handle;
		return `/${handle && handle !== 'handle.invalid' ? handle : user.did}`;
	});

	// "Try it": a handle is enough to show someone's name, picture and latest post.
	const searchActors = createActorSearch({ host: BSKY_API_URL });
	let handle = $state('');
	let visitor = $state<{ profile: HomeProfile; post?: HomePost }>();
	let trying = $state(false);
	let tryError = $state('');
	let signingIn = $state(false);

	async function tryHandle(value = handle) {
		let actor = value.trim().replace(/^@/, '');
		if (!actor) return;
		if (!actor.startsWith('did:') && !actor.includes('.')) actor += '.bsky.social';
		trying = true;
		tryError = '';
		try {
			visitor = await loadVisitor(actor, BSKY_API_URL);
		} catch {
			tryError = "Couldn't find that account.";
		} finally {
			trying = false;
		}
	}

	async function start() {
		if (!visitor) return atProtoLoginModalState.show();
		signingIn = true;
		try {
			await login(visitor.profile.handle);
		} catch {
			signingIn = false;
			atProtoLoginModalState.show();
		}
	}

	// The game loads when its card scrolls into view.
	let Dino = $state<typeof import('#lib/cards/games/DinoGameCard/DinoGameCard.svelte').default>();
	function lazyDino(node: HTMLElement) {
		const observer = new IntersectionObserver(
			async ([entry]) => {
				if (!entry.isIntersecting) return;
				observer.disconnect();
				Dino = (await import('#lib/cards/games/DinoGameCard/DinoGameCard.svelte')).default;
			},
			{ rootMargin: '200px' }
		);
		observer.observe(node);
		return () => observer.disconnect();
	}

	const post = $derived(visitor?.post ?? (visitor ? undefined : data.post));

	let accent = $state<AccentColor>('pink');
	let base = $state<BaseColor>('stone');

	const kinds = [
		'Links',
		'Photos',
		'Text',
		'Maps',
		'Bluesky posts',
		'Blog posts',
		'Events',
		'Guestbook',
		'GitHub',
		'Spotify',
		'Apple Music',
		'YouTube',
		'Last.fm',
		'Livestreams',
		'GIFs',
		'Countdown',
		'Tetris'
	];

	const link =
		'hover:text-accent-700 dark:hover:text-accent-400 focus-visible:outline-accent-700 dark:focus-visible:outline-accent-300 rounded transition-colors focus-visible:outline-2 focus-visible:outline-offset-2';
	const title = 'text-xl leading-tight font-semibold @sm/card:text-2xl';
	const body = 'text-base-700 dark:text-base-300 accent:text-base-900 text-sm leading-snug';
</script>

<Head
	favicon={null}
	title="{BRAND.name} · {BRAND.tagline}"
	description={BRAND.description}
	image="{BRAND.url}/og-home.png"
	accentColor="pink"
	baseColor="stone"
/>
<svelte:head>
	<link rel="canonical" href="{BRAND.url}/" />
	<meta property="og:type" content="website" />
	<meta property="og:url" content="{BRAND.url}/" />
	<meta property="og:site_name" content={BRAND.name} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
</svelte:head>

{#snippet cta(size: 'md' | 'lg')}
	{#if own}
		<Button href="{own}/edit" {size}>Edit your page</Button>
		<Button href={own} {size} variant="secondary">View it</Button>
	{:else}
		<Button {size} loading={signingIn} onclick={start}>
			{visitor ? 'Make it real' : 'Make yours'}
		</Button>
	{/if}
{/snippet}

{#snippet legal(className: string)}
	<footer class={['text-base-600 dark:text-base-400 text-xs', className]}>
		<a href="/imprint" class={link}>Imprint</a>
		<span class="mx-1 opacity-50">&middot;</span>
		<a href="/privacy" class={link}>Privacy</a>
		<span class="mx-1 opacity-50">&middot;</span>
		<a href="/terms" class={link}>Terms</a>
		<span class="mx-1 opacity-50">&middot;</span>
		<a href={BRAND.source} class={link}>GitHub</a>
	</footer>
{/snippet}

<div class="@container/wrapper relative w-full overflow-x-hidden">
	<header
		class="mx-auto flex max-w-lg flex-col justify-between px-8 @5xl/wrapper:fixed @5xl/wrapper:h-screen @5xl/wrapper:w-1/4 @5xl/wrapper:max-w-none @5xl/wrapper:px-12"
	>
		<div class="flex flex-col gap-4 pt-14 @5xl/wrapper:pt-12">
			{#if visitor?.profile.avatar}
				<img
					src={visitor.profile.avatar}
					alt=""
					class="border-base-400 dark:border-base-800 bg-base-200 dark:bg-base-800 size-32 rounded-full border object-cover @5xl/wrapper:size-44"
				/>
			{:else}
				<svg viewBox="0 0 180 180" class="size-24 @5xl/wrapper:size-32" aria-hidden="true">
					<rect width="100" height="100" rx="26" class="fill-accent-400" />
					<rect x="115" width="65" height="100" rx="22" class="fill-base-300 dark:fill-base-700" />
					<rect y="115" width="180" height="65" rx="22" class="fill-base-900 dark:fill-base-100" />
				</svg>
			{/if}

			<h1 class="text-4xl font-bold text-balance wrap-anywhere">
				{#if visitor}
					{visitor.profile.displayName || visitor.profile.handle}
				{:else}
					Your own website, the fun way
				{/if}
			</h1>

			<p class="text-base-700 dark:text-base-300 text-lg leading-snug">
				{#if visitor}
					This could be <span class="text-base-950 dark:text-base-50 font-medium wrap-anywhere">
						{BRAND.domain}/{visitor.profile.handle}
					</span>. Sign in and fill it with cards.
				{:else}
					Build a page out of cards. It's free, and it lives in your Bluesky account, not ours.
				{/if}
			</p>

			<div class="flex flex-wrap items-center gap-2">
				{@render cta('lg')}
				{#if visitor}
					<Button
						variant="ghost"
						size="lg"
						onclick={() => {
							visitor = undefined;
							handle = '';
						}}
					>
						Not you?
					</Button>
				{/if}
			</div>
		</div>
		{@render legal('hidden pb-8 @5xl/wrapper:block')}
	</header>

	<main
		class="mx-auto max-w-lg @5xl/wrapper:grid @5xl/wrapper:max-w-7xl @5xl/wrapper:grid-cols-4"
		onclickcapture={(event) => {
			if (!dragged) return;
			event.preventDefault();
			event.stopPropagation();
		}}
	>
		<div></div>
		<div
			class="home-grid -mb-[18%] @5xl/wrapper:col-start-2 @5xl/wrapper:-col-end-1 [&>div]:py-4 @5xl/wrapper:[&>div]:py-8"
		>
			<EditableGrid
				bind:items
				{isMobile}
				selectedCardId={null}
				isCoarse={false}
				onlayoutchange={afterDrag}
				ondeselect={() => {}}
			>
				{#each items as item (item.id)}
					{#if item.id === 'hello'}
						<HomeCard {item}>
							<div class="flex h-full flex-col justify-between gap-2 p-5">
								<p class="text-2xl leading-tight font-semibold @md/card:text-3xl">
									This page is a {BRAND.name}, too.
									<span class="pointer-coarse:hidden">Drag the cards around.</span>
								</p>
								<button
									type="button"
									class="bg-base-950 text-base-50 hover:bg-base-800 focus-visible:outline-base-950 w-fit cursor-pointer rounded-2xl px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
									onclick={() => shuffle(items, isMobile)}
								>
									Shuffle
								</button>
							</div>
						</HomeCard>
					{:else if item.id === 'post'}
						<HomeCard {item} label={visitor ? 'Your latest post' : 'Latest post'}>
							{#if post}
								{#key post.href}<HomePostView {post} eager={!visitor} />{/key}
							{:else}
								<div class="flex h-full items-center justify-center p-6 text-center {body}">
									Your newest post shows up here by itself.
								</div>
							{/if}
						</HomeCard>
					{:else if item.id === 'yours'}
						<HomeCard {item}>
							<div class="flex h-full flex-col justify-center gap-3 p-5">
								{#if own}
									<p class={title}>Welcome back.</p>
									<div class="flex flex-wrap gap-2">{@render cta('md')}</div>
								{:else}
									<p class={title}>On Bluesky? Try your handle.</p>
									<form
										class="flex gap-2"
										onsubmit={(event) => {
											event.preventDefault();
											tryHandle();
										}}
									>
										<ActorSearchField
											bind:value={handle}
											{searchActors}
											onSelect={(actor) => tryHandle(actor.handle)}
											label="Your Bluesky handle"
											placeholder="you.bsky.social"
											class="flex-1"
										/>
										<Button type="submit" variant="secondary" size="lg" loading={trying}>
											Try
										</Button>
									</form>
									<p class={body} role="status">
										{tryError || 'Nothing is saved until you sign in.'}
									</p>
								{/if}
							</div>
						</HomeCard>
					{:else if item.id === 'dino'}
						<HomeCard {item} label="Games, too">
							<div class="dino h-full w-full" {@attach lazyDino}>
								{#if Dino}<Dino />{/if}
							</div>
						</HomeCard>
					{:else if item.id === 'draw'}
						<HomeCard {item}><HomeDraw bind:item={items[items.indexOf(item)]} /></HomeCard>
					{:else if item.id === 'free'}
						<HomeCard {item}>
							<div class="flex h-full flex-col justify-end p-5">
								<p class="text-4xl font-bold @sm/card:text-5xl">Free</p>
								<p class="{body} mt-1">No new account. Your Bluesky login is enough.</p>
							</div>
						</HomeCard>
					{:else if item.id === 'sites'}
						<HomeCard {item} label="Just updated">
							<div
								class="flex h-full items-center gap-3 overflow-x-auto overflow-y-hidden px-4 pt-8"
							>
								{#each data.sites as site (site.did)}
									<a
										href="/{site.handle}"
										data-sveltekit-preload-data="off"
										draggable="false"
										class="bg-base-100 dark:bg-base-800 hover:bg-base-200 dark:hover:bg-base-700 focus-visible:outline-accent-700 dark:focus-visible:outline-accent-300 flex w-36 shrink-0 flex-col items-center gap-2 rounded-2xl p-3 transition-colors focus-visible:outline-2 @3xl/card:w-44 @3xl/card:gap-3 @3xl/card:py-5"
									>
										{#if site.avatar}
											<img
												src={site.avatar}
												alt=""
												width="96"
												height="96"
												loading="lazy"
												draggable="false"
												class="bg-base-200 dark:bg-base-900 size-24 rounded-full object-cover @3xl/card:size-32"
											/>
										{:else}
											<span class="bg-base-300 dark:bg-base-700 size-24 rounded-full"></span>
										{/if}
										<span class="line-clamp-1 max-w-full text-sm font-semibold">
											{site.displayName || site.handle}
										</span>
									</a>
								{:else}
									<p class="{body} w-full text-center">Real pages show up here.</p>
								{/each}
							</div>
						</HomeCard>
					{:else if item.id === 'colors'}
						<HomeCard {item}>
							<div class="flex h-full flex-col justify-center p-5">
								<PalettePicker
									bind:accent
									bind:base
									onchange={(palette) => {
										const root = document.documentElement;
										root.classList.remove(...accentColors, ...baseColors);
										root.classList.add(palette.accent, palette.base);
									}}
								/>
							</div>
						</HomeCard>
					{:else if item.id === 'layouts'}
						<HomeCard {item}>
							<div class="flex h-full flex-col justify-between p-5">
								<div class="flex items-end gap-2" aria-hidden="true">
									<span
										class="border-base-400 dark:border-base-600 grid h-12 w-16 grid-cols-3 gap-1 rounded-lg border-2 p-1"
									>
										<span class="bg-accent-400 col-span-2 rounded-sm"></span>
										<span class="bg-base-400 dark:bg-base-600 rounded-sm"></span>
									</span>
									<span
										class="border-base-400 dark:border-base-600 grid h-12 w-7 gap-1 rounded-lg border-2 p-1"
									>
										<span class="bg-accent-400 rounded-sm"></span>
										<span class="bg-base-400 dark:bg-base-600 rounded-sm"></span>
									</span>
								</div>
								<p class={body}>
									<span class="text-base-950 dark:text-base-50 font-semibold">Two layouts.</span>
									One for phones, one for big screens.
								</p>
							</div>
						</HomeCard>
					{:else if item.id === 'domain'}
						<HomeCard {item}>
							<div class="flex h-full flex-col justify-between p-5">
								<p
									class="bg-base-50 dark:bg-base-800 text-base-600 dark:text-base-400 w-fit max-w-full truncate rounded-full px-3 py-1.5 font-mono text-xs"
									aria-hidden="true"
								>
									yourname.com
								</p>
								<p class={body}>
									<span class="text-base-950 dark:text-base-50 font-semibold">Your domain.</span>
									Point it here whenever you like.
								</p>
							</div>
						</HomeCard>
					{:else if item.id === 'open'}
						<HomeCard {item}>
							<div class="flex h-full flex-col justify-center gap-2 p-5">
								<p class={title}>It stays yours.</p>
								<p class={body}>
									Your page is saved in your own account, so you can take it with you and other apps
									can read it. If {BRAND.name} ever shuts down, anyone can bring it back: it's
									<a href={BRAND.source} class="underline {link}">open source</a>, and turning into
									an open format others can build on.
								</p>
							</div>
						</HomeCard>
					{:else if item.id === 'kinds'}
						<HomeCard {item}>
							<div class="flex h-full flex-col justify-center gap-3 p-5">
								<p class={title}>70+ kinds of cards</p>
								<ul class="flex flex-wrap gap-1.5 overflow-hidden">
									{#each kinds as kind (kind)}
										<li
											class="bg-base-50 dark:bg-base-800 rounded-full px-2.5 py-1 text-xs @sm/card:text-sm"
										>
											{kind}
										</li>
									{/each}
								</ul>
							</div>
						</HomeCard>
					{:else if item.id === 'start'}
						<HomeCard {item}>
							<div class="flex h-full items-center justify-center gap-2">{@render cta('lg')}</div>
						</HomeCard>
					{/if}
				{/each}
			</EditableGrid>
		</div>
	</main>

	{@render legal('relative pb-8 text-center @5xl/wrapper:hidden')}
</div>

<style>
	@media (pointer: fine) {
		.home-grid :global(.card) {
			cursor: grab;
		}
	}
	/* Let a swipe over the game scroll the page; a tap still jumps. */
	.dino :global(canvas) {
		touch-action: pan-y;
	}
</style>
