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
		Layout: ['grid', 'links', 'card', 'hero', 'split', 'text', 'divider'],
		Media: ['gallery', 'carousel', 'collage', 'zine', 'marquee'],
		Writing: ['quote', 'accordion', 'timeline'],
		Social: ['neighbors', 'buttons', 'guestbook', 'webring', 'now']
	};
	const uid = $props.id();
	const cues: Record<string, string> = {
		neighbors: 'Blogroll',
		buttons: '88×31 badges',
		guestbook: 'Public replies',
		webring: 'Previous / next site',
		now: 'Personal updates'
	};
	const keywords: Record<string, string> = {
		grid: 'cards bento',
		links: 'links cards column',
		hero: 'banner headline introduction cover landing call to action',
		split: 'columns two cards side by side feature about photo',
		card: 'single one whole wide image map video embed feature',
		gallery: 'images photos portfolio slideshow masonry',
		carousel: 'slider horizontal scroll cards',
		collage: 'poster canvas drawing scrapbook',
		zine: 'magazine album book pages',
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
		text: 'paragraph markdown'
	};
	const types = sectionKinds
		.filter((id) => id !== 'stickers' && (!isBlock(id) || blockEditor(id)))
		.flatMap((id) => {
			const choice = sections[id].create[0];
			if (!choice || !('preset' in choice)) return [];
			return {
				id,
				name: id === 'grid' ? 'Grid' : id === 'links' ? 'List' : sections[id].name,
				run: () => ed.addSection(choice.preset, id)
			};
		});
	let query = $state('');
	let category = $state('All');
	let list: HTMLDivElement;
	let field = $state<HTMLElement>();
	// The popover grows upwards: a shorter list of matches must not move the search field.
	let height = $state(0);
	let held = $state(0);
	$effect(() => {
		if (!query.trim() && category === 'All' && height) held = height;
	});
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
		const exact = ({ id, name }: (typeof types)[number]) =>
			`${name.toLowerCase()} ${keywords[id] ?? ''}`.split(' ').includes(term);
		return matches.sort((a, b) => Number(exact(b)) - Number(exact(a)));
	});
	async function choose(entry: (typeof types)[number]) {
		// Created together with its card, so cancelling the picker adds nothing.
		if (entry.id === 'card') return ed.pickCard?.();
		entry.run();
		const id = ed.currentId;
		ondone();
		if (!id) return;
		await tick();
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
		const next = i + steps[event.key];
		// Up from the first row goes back to search, as in the card chooser.
		if (next < 0 && event.key === 'ArrowUp') return field?.querySelector('input')?.focus();
		buttons[next]?.focus();
	}
</script>

<div bind:this={field} class="flex min-h-0 flex-1 flex-col gap-2">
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
		bind:clientHeight={height}
		data-section-browser
		style:--held={held ? `${held}px` : undefined}
		class="-mx-1 grid min-h-0 flex-1 grid-cols-2 content-start gap-1 overflow-y-auto overscroll-contain px-1 pb-4 md:max-h-[min(26rem,55dvh)] md:min-h-(--held) md:grid-cols-3"
		onkeydown={keys}
	>
		{#each filtered as entry, index (entry.id)}
			<button
				type="button"
				data-tile
				data-enter={query.trim() && index === 0 ? '' : undefined}
				aria-label={entry.name}
				aria-describedby={cues[entry.id] ? `${uid}-${entry.id}` : undefined}
				class="group/sample hover:bg-base-100 dark:hover:bg-base-700/70 data-enter:bg-base-100 dark:data-enter:bg-base-700/70 focus-visible:outline-accent-500 grid cursor-pointer content-start gap-1.5 rounded-2xl p-1.5 pb-2 text-left text-xs font-medium outline-offset-[-2px] transition-colors focus-visible:outline-2"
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
		{:else}
			<div
				class="text-base-600 dark:text-base-400 col-span-full grid justify-items-start gap-1 px-2 py-3 text-[.8125rem]"
			>
				<span role="status">No sections match “{query.trim().slice(0, 40)}”.</span>
				<Button
					variant="ghost"
					size="sm"
					class="-ml-3"
					onclick={() => {
						field?.querySelector('input')?.focus();
						// Let the click finish before its button disappears (see Chooser).
						setTimeout(() => (query = ''));
					}}
				>
					Show all sections
				</Button>
			</div>
		{/each}
	</div>
</div>
