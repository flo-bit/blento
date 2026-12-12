<script lang="ts">
	import { Button, Input } from '@atmo-dev/kit';
	import { tick } from 'svelte';
	import { isBlock } from '#lib/page/blocks.ts';
	import { blockEditor } from '#lib/page-blocks/editor.ts';
	import { sections, sectionKinds } from '#lib/page/sections.ts';
	import SectionSample from './SectionSample.svelte';
	import type { EditorState } from '../editor.svelte.ts';
	let { ed, ondone }: { ed: EditorState; ondone: () => void } = $props();
	const categories = {
		Layout: ['grid', 'links', 'hero', 'split', 'text', 'divider'],
		Media: ['gallery', 'carousel', 'collage', 'zine', 'stickers', 'marquee'],
		Writing: ['quote', 'accordion', 'timeline'],
		Social: ['neighbors', 'buttons', 'guestbook', 'webring', 'now'],
		Live: ['feed']
	};
	const uid = $props.id();
	const cues: Record<string, string> = {
		neighbors: 'Blogroll',
		buttons: '88×31 badges',
		guestbook: 'Public replies',
		webring: 'Previous / next site',
		now: 'Personal updates',
		feed: 'Posts, blogs, events'
	};
	const keywords: Record<string, string> = {
		grid: 'cards bento',
		links: 'links cards column',
		hero: 'banner headline introduction cover landing call to action',
		split: 'columns feature about photo',
		gallery: 'images photos portfolio slideshow masonry',
		carousel: 'slider horizontal scroll cards',
		collage: 'poster canvas drawing scrapbook',
		zine: 'magazine album book pages',
		stickers: 'sticker sheet decorations',
		marquee: 'ticker scrolling logos',
		quote: 'testimonial',
		accordion: 'questions faq details answers',
		timeline: 'history resume cv dated entries',
		divider: 'line horizontal space separator stars wave',
		neighbors: 'neighbours friends people credits sites',
		buttons: '88x31',
		guestbook: 'messages comments visitors',
		webring: 'ring friends sites',
		now: 'status listening',
		feed: 'blog bluesky feed rss publications articles writing calendar',
		text: 'paragraph markdown'
	};
	const types = [
		...sectionKinds
			.filter((id) => !isBlock(id) || blockEditor(id))
			.flatMap((id) => {
				const choice = sections[id].create[0];
				if (!choice || !('preset' in choice)) return [];
				return {
					id,
					name: id === 'grid' ? 'Grid' : id === 'links' ? 'List' : sections[id].name,
					run: () => ed.addSection(choice.preset, id)
				};
			}),
		{ id: 'feed', name: 'Live list', run: () => ed.addList('posts') }
	];
	let query = $state('');
	let category = $state('All');
	let list: HTMLDivElement;
	let groups = $derived(
		Object.entries(categories)
			.map(([name, ids]) => ({
				name,
				entries: ids.flatMap((id) => types.find((t) => t.id === id) ?? [])
			}))
			.filter((g) => g.entries.length)
	);
	let filtered = $derived.by(() => {
		const entries = groups
			.filter((g) => category === 'All' || category === g.name)
			.flatMap((g) => g.entries);
		const term = query.toLowerCase().trim();
		if (!term) return entries;
		const words = term.split(/\s+/);
		const matches = entries.filter(({ id, name }) => {
			const text = `${name} ${cues[id] ?? ''} ${keywords[id] ?? ''}`.toLowerCase();
			return words.every((word) => text.includes(word));
		});
		// Enter should pick the live feed for “blog” before matching “Blogroll”.
		const exact = ({ id, name }: (typeof types)[number]) =>
			`${name.toLowerCase()} ${keywords[id] ?? ''}`.split(' ').includes(term);
		return matches.sort((a, b) => Number(exact(b)) - Number(exact(a)));
	});
	async function choose(entry: (typeof types)[number]) {
		entry.run();
		const id = ed.currentId;
		ondone();
		if (!id) return;
		await tick();
		if (entry.id === 'feed') ed.select(id, true);
		document
			.querySelector(`[data-section="${CSS.escape(id)}"]`)
			?.scrollIntoView({ block: 'nearest' });
	}
	function keys(event: KeyboardEvent) {
		const buttons = [...list.querySelectorAll('button')];
		const i = buttons.indexOf(event.target as HTMLButtonElement);
		const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
		const steps: Record<string, number> = {
			ArrowDown: columns,
			ArrowUp: -columns,
			ArrowRight: 1,
			ArrowLeft: -1
		};
		if (i < 0 || !Object.hasOwn(steps, event.key)) return;
		event.preventDefault();
		buttons[i + steps[event.key]]?.focus();
	}
</script>

<div class="flex min-h-0 flex-1 flex-col gap-2">
	<Input
		type="search"
		aria-label="Search sections"
		placeholder="Search sections"
		data-autofocus
		value={query}
		oninput={(event) => {
			query = event.currentTarget.value;
			category = 'All';
			list.scrollTop = 0;
		}}
		onkeydown={(e) => {
			if (e.isComposing) return;
			if (e.key === 'Enter' && filtered.length) choose(filtered[0]);
			else if (e.key === 'ArrowDown') {
				e.preventDefault();
				list.querySelector('button')?.focus();
			}
		}}
	/>
	<div class="flex flex-wrap gap-0.5">
		{#each ['All', ...groups.map((g) => g.name)] as name (name)}<Button
				variant="ghost"
				size="sm"
				class="aria-pressed:bg-base-200 dark:aria-pressed:bg-base-700 h-8 rounded-full px-2.5 text-xs"
				aria-pressed={category === name}
				onclick={() => {
					category = name;
					query = '';
					list.scrollTop = 0;
				}}
			>
				{name}
			</Button>{/each}
	</div>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		bind:this={list}
		data-section-browser
		class="-mx-1 grid min-h-0 flex-1 grid-cols-2 content-start gap-1 overflow-y-auto overscroll-contain px-1 pb-4 md:max-h-[min(26rem,55dvh)] md:grid-cols-3"
		onkeydown={keys}
	>
		{#each filtered as entry (entry.id)}
			<button
				type="button"
				data-tile
				aria-label={entry.name}
				aria-describedby={cues[entry.id] ? `${uid}-${entry.id}` : undefined}
				class="group/sample hover:bg-base-100 dark:hover:bg-base-700/70 focus-visible:outline-accent-500 grid cursor-pointer content-start gap-1.5 rounded-2xl p-1.5 pb-2 text-left text-xs font-medium outline-offset-[-2px] transition-colors focus-visible:outline-2"
				onclick={() => choose(entry)}
			>
				<span class="bg-base-100 dark:bg-base-950/60 block overflow-hidden rounded-xl">
					<SectionSample kind={entry.id} />
				</span>
				<span class="px-1">
					{entry.name}
					{#if cues[entry.id]}<span
							id="{uid}-{entry.id}"
							class="block text-[11px] font-normal opacity-70"
						>
							{cues[entry.id]}
						</span>{/if}
				</span>
			</button>
		{:else}<p class="col-span-full px-2 py-5 text-sm opacity-65">No matching sections.</p>{/each}
	</div>
</div>
