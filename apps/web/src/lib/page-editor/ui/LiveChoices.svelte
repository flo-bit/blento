<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { CalendarDays, Newspaper, Rss } from '@sketchyicons/svelte';
	import { feedNames, newFeed, type FeedSource } from '../../page/feed.ts';
	import { platformSvg } from '../../page/platforms.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import List from '../../atmo/view/List.svelte';
	import type { ListEntry } from '../../page/types.ts';
	let {
		ed,
		ondone,
		section = false
	}: { ed: EditorState; ondone: () => void; section?: boolean } = $props();
	const choices = [
		{ kind: 'posts', hint: 'An account’s latest posts' },
		{ kind: 'blog', icon: Newspaper, hint: 'Articles by publication' },
		{ kind: 'events', icon: CalendarDays, hint: 'Hosted or pinned dates' },
		{ kind: 'rss', icon: Rss, hint: 'From an RSS or Atom URL' }
	] as const;
	let post = $state.raw<ListEntry>();
	// Only fetch the signed-in owner's post when discovery is open. Samples are never persisted.
	$effect(() => {
		if (!ed.publications) return;
		const did = ed.did;
		const controller = new AbortController();
		void import('../live.ts')
			.then((live) => live.preview(newFeed('posts'), did, controller.signal))
			.then((result) => {
				if (!controller.signal.aborted) post = result.entries[0];
			})
			.catch(() => {});
		return () => controller.abort();
	});
	function pick(kind: FeedSource['kind'], media = false) {
		const feed = newFeed(kind);
		if (media) {
			feed.sources[0].mediaOnly = true;
			feed.presentation = 'carousel';
		}
		ed.openFeed(feed, undefined, section);
		ondone();
	}
</script>

<div data-tiles class="grid grid-cols-2 gap-3 p-1">
	{#each choices as choice (choice.kind)}
		<button
			type="button"
			class="group outline-accent-500 grid min-w-0 cursor-pointer content-start gap-1.5 rounded-xl text-left focus-visible:outline-2"
			aria-label={feedNames[choice.kind]}
			data-tile
			onclick={() => pick(choice.kind)}
		>
			<span
				aria-hidden="true"
				class="bg-base-100 group-hover:bg-accent-100 dark:bg-base-900 dark:group-hover:bg-accent-950 relative grid h-24 w-full place-items-center overflow-hidden rounded-xl transition-colors"
			>
				<svg
					viewBox="0 0 180 96"
					class="h-full max-w-full motion-safe:transition-transform motion-safe:group-hover:scale-105"
					fill="currentColor"
				>
					{#if choice.kind === 'posts'}
						{#each [12, 56] as y (y)}<g transform="translate(27 {y})">
								<rect width="126" height="39" rx="8" class="dark:fill-base-800 fill-white" /><circle
									cx="15"
									cy="14"
									r="8"
									class="fill-accent-400"
								/><rect x="30" y="9" width="42" height="5" rx="2" opacity=".8" /><rect
									x="30"
									y="19"
									width="84"
									height="3"
									rx="1.5"
									opacity=".26"
								/><rect x="30" y="26" width="58" height="3" rx="1.5" opacity=".26" />
							</g>{/each}
					{:else if choice.kind === 'blog'}
						<rect
							x="28"
							y="12"
							width="124"
							height="96"
							rx="7"
							class="dark:fill-base-800 fill-white"
						/><rect x="36" y="20" width="108" height="37" rx="4" class="fill-accent-200" /><circle
							cx="115"
							cy="32"
							r="8"
							fill="white"
						/><path d="M36 50 Q58 23 84 44T144 37V57H36Z" class="fill-accent-500" /><rect
							x="36"
							y="65"
							width="81"
							height="7"
							rx="2"
						/><rect x="36" y="78" width="104" height="3" rx="1.5" opacity=".3" /><rect
							x="36"
							y="85"
							width="70"
							height="3"
							rx="1.5"
							opacity=".3"
						/>
					{:else if choice.kind === 'events'}
						{#each [0, 1, 2] as i (i)}<g transform="translate(23 {10 + i * 31})">
								<rect width="24" height="24" rx="4" class="fill-accent-500" /><text
									x="12"
									y="16"
									font-size="11"
									fill="white"
									font-weight="bold"
									text-anchor="middle"
								>
									{12 + i * 4}
								</text><rect
									x="33"
									y="4"
									width={i === 1 ? 98 : 75}
									height="6"
									rx="2"
									opacity=".75"
								/><rect x="33" y="15" width="53" height="4" rx="2" opacity=".25" />
							</g>{/each}
					{:else}
						{#each [0, 1, 2, 3] as i (i)}<g transform="translate(21 {15 + i * 21})">
								<circle cx="5" cy="4" r="4" class="fill-accent-500" /><rect
									x="16"
									width={i % 2 ? 70 : 93}
									height="7"
									rx="3"
									opacity=".68"
								/><rect x="116" width="22" height="7" rx="3" opacity=".15" />
							</g>{/each}
					{/if}
				</svg>
			</span>
			<span class="flex items-center gap-1.5 text-sm font-medium">
				{#if choice.kind === 'posts'}<span
						aria-hidden="true"
						class="size-4 text-[#1185fe] [&_svg]:size-full [&_svg]:fill-current"
					>
						{@html platformSvg('bluesky')}
					</span>{:else}<Icon img={choice.icon} size={16} />{/if}{feedNames[choice.kind]}
			</span>
			<span class="text-base-600 dark:text-base-400 text-xs">{choice.hint}</span>
		</button>
	{/each}
	<button
		class="bg-base-100 dark:bg-base-900 col-span-full flex min-w-0 cursor-pointer items-center gap-3 rounded-xl p-2 text-left text-sm"
		type="button"
		data-tile
		onclick={() => pick('posts', true)}
	>
		<span class="flex gap-1" aria-hidden="true">
			{#each [1, 2, 3] as i (i)}<span
					class="bg-accent-200 grid h-11 w-9 place-items-center overflow-hidden rounded-md"
				>
					<svg viewBox="0 0 36 44">
						<circle cx={i * 8} cy="12" r="5" fill="white" /><path
							d="M0 32 Q12 12 23 25 T36 24V44H0Z"
							class="fill-accent-500"
						/>
					</svg>
				</span>{/each}
		</span>Bluesky media carousel
	</button>
	{#if post}<div
			class="border-base-200 dark:border-base-700 relative order-first col-span-full min-w-0 rounded-xl border p-3"
		>
			<button
				type="button"
				class="mb-1 cursor-pointer text-xs font-medium after:absolute after:inset-0"
				onclick={() => pick('posts')}
			>
				Use my latest posts ↗
			</button>
			<div inert class="max-h-32 overflow-hidden wrap-anywhere"><List entries={[post]} /></div>
		</div>{/if}
</div>
