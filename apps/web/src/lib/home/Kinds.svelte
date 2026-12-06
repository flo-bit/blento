<script lang="ts">
	import '@fontsource-variable/nunito';
	import '@fontsource-variable/source-serif-4';

	// One made-up person as each kind of site, side by side, in the look picked below. Plain markup, no card code:
	// the content follows the fixtures in packages/atmo-page, the looks follow the theme presets.
	let { accent = $bindable('pink') }: { accent?: string } = $props();

	const looks = ['Classic', 'Minimal', 'Playful', 'Mono'] as const;
	const accents = [
		{ id: 'pink', label: 'Pink', dot: 'bg-pink-400' },
		{ id: 'amber', label: 'Amber', dot: 'bg-amber-400' },
		{ id: 'sky', label: 'Sky', dot: 'bg-sky-400' },
		{ id: 'violet', label: 'Violet', dot: 'bg-violet-400' }
	];
	const pages = ['Home', 'About', 'Blog'] as const;

	let look = $state<(typeof looks)[number]>('Classic');
	let current = $state<(typeof pages)[number]>('Blog');

	const person = {
		name: 'Jonas Weber',
		bio: 'Small tools for the open social web. Leipzig.',
		hello: 'I build small tools for the open social web and write about what I learn.',
		post: 'Moved my site this weekend.'
	};
	const posts = [
		['Why I moved my site into my own account', 'Nov 28', 'Owning it was the easy part.'],
		['A week with the bento grid', 'Nov 12', 'Notes on arranging a page out of cards.'],
		['Sketchbook, September', 'Sep 30', 'Drawings from a slow month.']
	];
	const links = ['Read the blog', 'Subscribe to the newsletter', 'Code on GitHub', 'Bluesky'];
	const projects = [
		['Paper Aces', 'A small card game.'],
		['Tidepool', 'Feeds without the noise.'],
		['Lathe', 'Resize images in the browser.']
	];

	const tab =
		'focus-visible:outline-accent-600 dark:focus-visible:outline-accent-400 cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2';
	const on = 'bg-base-900 text-base-50 dark:bg-base-100 dark:text-base-950';
	const off = 'text-base-600 hover:text-base-950 dark:text-base-400 dark:hover:text-base-50';
</script>

{#snippet avatar(size: string)}
	<span class="avatar {size}" aria-hidden="true">J</span>
{/snippet}

{#snippet grid()}
	<div class="cards">
		<div class="card wide"><p>{person.hello}</p></div>
		<div class="card photo" aria-hidden="true"></div>
		<div class="card">
			<p class="title">GitHub</p>
			<p class="link">jonas-example</p>
		</div>
		<div class="card accent">
			<p class="title">Newsletter</p>
			<p>One short email a week.</p>
		</div>
		<div class="card">
			<p class="muted">Latest post</p>
			<p class="mt-1">{person.post}</p>
		</div>
	</div>
{/snippet}

{#snippet postList(excerpts = false)}
	<ul class="posts">
		{#each posts as [title, date, excerpt] (title)}
			<li>
				<span>
					<span class="title block">{title}</span>
					{#if excerpts}<span class="muted mt-0.5 block">{excerpt}</span>{/if}
				</span>
				<span class="muted">{date}</span>
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet frame(label: string, text: string, content: import('svelte').Snippet)}
	<figure class="min-w-0">
		<div
			class="preview border-base-200 dark:border-base-800 h-[26rem] overflow-hidden rounded-2xl border"
			data-look={look}
		>
			{@render content()}
		</div>
		<figcaption class="mt-3 px-1">
			<span class="font-semibold">{label}</span>
			<span class="text-base-600 dark:text-base-400 block text-sm text-pretty">{text}</span>
		</figcaption>
	</figure>
{/snippet}

{#snippet bento()}
	<div class="p-4">
		<div class="flex items-center gap-3">
			{@render avatar('size-11')}
			<div>
				<p class="name">{person.name}</p>
				<p class="muted">Leipzig</p>
			</div>
		</div>
		<div class="mt-4">{@render grid()}</div>
	</div>
{/snippet}

{#snippet linktree()}
	<div class="flex flex-col items-center px-5 pt-8 text-center">
		{@render avatar('size-16')}
		<p class="name mt-3">{person.name}</p>
		<p class="muted mt-1">{person.bio}</p>
		<div class="mt-5 flex w-full flex-col gap-(--gap)">
			{#each links as label (label)}
				<span class="button">{label}</span>
			{/each}
		</div>
	</div>
{/snippet}

{#snippet sections()}
	<div class="p-4">
		<div class="flex items-center gap-3">
			{@render avatar('size-11')}
			<p class="name">{person.name}</p>
		</div>
		<p class="lead mt-4">{person.hello}</p>
		<p class="title mt-5">Projects</p>
		<div class="mt-2 grid grid-cols-2 gap-(--gap)">
			{#each projects as [title, text], i (title)}
				<div class="card {i === 0 ? 'accent' : ''}">
					<p class="title">{title}</p>
					<p>{text}</p>
				</div>
			{/each}
		</div>
		<p class="title mt-5">Writing</p>
		<div class="mt-1">{@render postList()}</div>
	</div>
{/snippet}

{#snippet multipage()}
	<div class="px-4">
		<div class="rule flex items-center justify-between gap-2 py-2.5">
			{@render avatar('size-6')}
			<div class="flex">
				{#each pages as page (page)}
					<button
						type="button"
						aria-pressed={current === page}
						onclick={() => (current = page)}
						class="nav"
					>
						{page}
					</button>
				{/each}
			</div>
		</div>
		<div class="pt-4">
			{#if current === 'Home'}
				{@render grid()}
			{:else if current === 'About'}
				<p class="name">About</p>
				<p class="lead mt-3">
					I am Jonas, a developer in Leipzig. I build small, boring, reliable tools.
				</p>
				<p class="mt-3">
					This site lives in my own account. If the app I made it with disappears, the site does
					not.
				</p>
			{:else}
				<p class="name">Blog</p>
				<div class="mt-3">{@render postList(true)}</div>
			{/if}
		</div>
	</div>
{/snippet}

<section class="mt-12 sm:mt-14" aria-label="Kinds of sites">
	<div class="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 sm:gap-y-8 lg:grid-cols-4">
		{@render frame('Bento', 'A grid of cards.', bento)}
		{@render frame('Links', 'Your links in one column.', linktree)}
		{@render frame('Sections', 'One long page.', sections)}
		{@render frame('Multipage', 'Several pages, with a blog.', multipage)}
	</div>

	<div class="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
		<div class="flex flex-wrap gap-1">
			{#each looks as item (item)}
				<button
					type="button"
					aria-pressed={look === item}
					onclick={() => (look = item)}
					class="{tab} {look === item ? on : off}"
				>
					{item}
				</button>
			{/each}
		</div>
		<div class="flex gap-2.5">
			{#each accents as item (item.id)}
				<button
					type="button"
					aria-label={item.label}
					aria-pressed={accent === item.id}
					onclick={() => (accent = item.id)}
					class="{item.dot} outline-base-900 dark:outline-base-100 size-6 cursor-pointer rounded-full outline-offset-2 focus-visible:outline-2 {accent ===
					item.id
						? 'outline-2'
						: ''}"
				></button>
			{/each}
		</div>
	</div>
</section>

<style>
	/* The four looks: the values of the theme presets (Classic, Minimal, Playful, Mono), scaled
	   down for a preview. Colours come from the page's base and accent ramps. */
	.preview {
		--pg: var(--base-50);
		--tx: var(--base-950);
		--mu: var(--base-600);
		--lk: var(--accent-600);
		--card: color-mix(in srgb, var(--base-200) 50%, transparent);
		--card-bd: transparent;
		--bw: 0px;
		--acc: var(--accent-400);
		--acc-tx: var(--base-950);
		--btn: var(--accent-400);
		--btn-tx: var(--base-950);
		--r: 1rem;
		--rb: 0.75rem;
		--ra: 9999px;
		--sh: none;
		--ff: inherit;
		--fh: inherit;
		--tw: 700;
		--gap: 0.5rem;

		background: var(--pg);
		color: var(--tx);
		font-family: var(--ff);
		font-size: 0.75rem;
		line-height: 1.4;
	}
	/* On a phone the four previews stay side by side, two by two, drawn smaller. */
	@media (max-width: 639px) {
		.preview {
			zoom: 0.62;
		}
	}
	:global(.dark) .preview {
		--pg: var(--base-900);
		--tx: var(--base-50);
		--mu: var(--base-400);
		--lk: var(--accent-400);
		--card: color-mix(in srgb, var(--base-950) 50%, transparent);
		--acc: var(--accent-500);
		--btn: var(--accent-500);
	}

	.preview[data-look='Minimal'] {
		--pg: white;
		--lk: var(--accent-700);
		--card: transparent;
		--acc: var(--accent-100);
		--acc-tx: var(--accent-950);
		--btn: var(--base-900);
		--btn-tx: var(--base-50);
		--r: 0.375rem;
		--rb: 0.25rem;
		--fh: 'Source Serif 4 Variable', ui-serif, Georgia, serif;
		--tw: 600;
		--gap: 0.75rem;
	}
	:global(.dark) .preview[data-look='Minimal'] {
		--pg: var(--base-950);
		--lk: var(--accent-300);
		--acc: var(--accent-950);
		--acc-tx: var(--accent-100);
		--btn: var(--base-100);
		--btn-tx: var(--base-950);
	}

	.preview[data-look='Playful'] {
		--pg: var(--accent-50);
		--mu: var(--base-700);
		--lk: var(--accent-800);
		--card: var(--accent-100);
		--acc: var(--accent-300);
		--btn: var(--accent-300);
		--r: 1.5rem;
		--rb: 9999px;
		--sh: 0 3px 0 0 var(--accent-300);
		--ff: 'Nunito Variable', ui-rounded, system-ui, sans-serif;
		--fh: var(--ff);
		--tw: 800;
	}
	:global(.dark) .preview[data-look='Playful'] {
		--pg: var(--base-950);
		--mu: var(--base-300);
		--lk: var(--accent-300);
		--card: var(--accent-950);
		--sh: 0 3px 0 0 var(--accent-800);
	}

	.preview[data-look='Mono'] {
		--lk: var(--accent-800);
		--card: transparent;
		--card-bd: var(--base-900);
		--bw: 1px;
		--acc: var(--accent-300);
		--btn: var(--base-950);
		--btn-tx: var(--base-50);
		--r: 0px;
		--rb: 0px;
		--ra: 0px;
		--ff: var(--blento-font-mono);
		--fh: var(--ff);
		--tw: 600;
		--gap: 0.375rem;
		font-size: 0.6875rem;
	}
	:global(.dark) .preview[data-look='Mono'] {
		--pg: var(--base-950);
		--lk: var(--accent-300);
		--card-bd: var(--base-300);
		--btn: var(--base-50);
		--btn-tx: var(--base-950);
	}

	.avatar {
		align-items: center;
		background: var(--acc);
		border-radius: var(--ra);
		color: var(--acc-tx);
		display: flex;
		flex-shrink: 0;
		font-family: var(--fh);
		font-weight: var(--tw);
		justify-content: center;
	}
	.name {
		font-family: var(--fh);
		font-size: 1.0625rem;
		font-weight: var(--tw);
		letter-spacing: -0.01em;
		line-height: 1.2;
	}
	.title {
		font-family: var(--fh);
		font-weight: var(--tw);
	}
	.lead {
		font-size: 0.875rem;
		line-height: 1.4;
	}
	.muted {
		color: var(--mu);
	}
	.link {
		color: var(--lk);
	}
	.cards {
		display: grid;
		gap: var(--gap);
		grid-auto-rows: 5.75rem;
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.wide {
		grid-column: span 2;
	}
	.card {
		background: var(--card);
		border: var(--bw) solid var(--card-bd);
		border-radius: var(--r);
		box-shadow: var(--sh);
		overflow: hidden;
		padding: 0.75rem;
	}
	.card.accent {
		background: var(--acc);
		color: var(--acc-tx);
	}
	.card.photo {
		background: linear-gradient(135deg, var(--accent-300), var(--accent-600));
	}
	.button {
		background: var(--btn);
		border-radius: var(--rb);
		box-shadow: var(--sh);
		color: var(--btn-tx);
		font-family: var(--fh);
		font-weight: 600;
		padding: 0.625rem 0.75rem;
	}
	.posts li {
		align-items: baseline;
		border-top: 1px solid color-mix(in srgb, var(--tx) 12%, transparent);
		display: flex;
		gap: 1rem;
		justify-content: space-between;
		padding: 0.5rem 0;
	}
	.posts li > .muted {
		flex-shrink: 0;
	}
	.rule {
		border-bottom: 1px solid color-mix(in srgb, var(--tx) 12%, transparent);
	}
	.nav {
		border-radius: var(--rb);
		color: var(--mu);
		cursor: pointer;
		padding: 0.1875rem 0.5rem;
	}
	.nav:hover,
	.nav[aria-pressed='true'] {
		color: var(--tx);
	}
	.nav[aria-pressed='true'] {
		background: color-mix(in srgb, var(--tx) 8%, transparent);
	}
	.nav:focus-visible {
		outline: 2px solid var(--lk);
		outline-offset: 2px;
	}
</style>
