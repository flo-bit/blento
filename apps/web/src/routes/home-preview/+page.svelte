<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { tick, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import Preview from '#lib/home/iterations/Preview.svelte';
	import '#lib/home/iterations/preview-touch.css';
	import Switcher from '#lib/home/iterations/Switcher.svelte';
	import { layouts, readLayout, type LayoutId } from '#lib/home/iterations/SwitcherLayouts.ts';
	import { readStyle, writeStyle } from '#lib/home/iterations/preview-choice.ts';
	import { findProject } from '#lib/home/iterations/project-navigation.ts';
	import type { Choice } from '#lib/page-editor/design/catalog.ts';

	// The address picks where to start; after that the choices live here and the address follows.
	const read = ({ searchParams }: { searchParams: Pick<URLSearchParams, 'get'> }) => ({
		layout: readLayout(searchParams.get('layout')),
		picked: readStyle(searchParams)
	});
	const start = untrack(() => read(page.url));
	let dock: Switcher;
	let layout = $state(start.layout);
	let picked = $state.raw(start.picked);
	// Keep the cards in the same scheme as the page, including the temporary light preview.
	const dark = new MediaQuery('prefers-color-scheme: dark', false);
	const scheme = $derived(!page.data.previewLight && dark.current ? 'dark' : 'light');
	const choice = $derived<Choice>({ ...picked, scheme });
	// Colors that are looked at, not chosen: on the page, but not in the address or the editor.
	let tried = $state.raw<Choice>();
	const shown = $derived<Choice>({ ...(tried ?? picked), scheme });
	const project = $derived(
		layout === 'carousel' ? findProject(page.url.searchParams.get('project')) : undefined
	);
	const name = $derived(project?.title ?? layouts.find(({ id }) => id === layout)?.name);

	afterNavigate(({ type, shallow, from, to }) => {
		if (type === 'enter') {
			// Drop old mode choices and unknown projects before handing the address to the editor.
			const params = page.url.searchParams;
			if (params.has('mode') || (params.has('project') && !project)) remember();
			return;
		}
		if (shallow || !to) return;
		tried = undefined;
		// Pages within a site share the live style, including colors mixed by hand.
		if (from && readLayout(to.url.searchParams.get('layout')) === layout) {
			if (layout === 'carousel') {
				const previous = findProject(from.url.searchParams.get('project'));
				focusProject(type === 'popstate' && !project ? previous?.slug : undefined);
				return remember();
			}
			if (
				layout === 'blog' &&
				from.url.searchParams.get('post') !== to.url.searchParams.get('post')
			)
				return remember();
		}
		({ layout, picked } = read(to.url));
	});

	// Kit restores scroll on Back. Return focus to the print when it's in view, otherwise the menu.
	function focusProject(slug?: string) {
		const site = document.querySelector('[data-layout-preview="carousel"]');
		const cover = slug
			? site?.querySelector<HTMLElement>(`.project-cover[href$="project=${slug}"]`)
			: null;
		const rect = cover?.getBoundingClientRect();
		const target =
			rect && rect.top < innerHeight && rect.bottom > 0
				? cover
				: site?.querySelector<HTMLElement>('nav [aria-current="page"]');
		target?.focus({ preventScroll: true });
	}

	function remember() {
		const url = new URL(location.href);
		url.searchParams.set('layout', layout);
		if (layout !== 'blog') url.searchParams.delete('post');
		if (!project) url.searchParams.delete('project');
		writeStyle(url.searchParams, picked);
		if (url.href === location.href) return;
		void goto(url, { shallow: true, replace: true, reset: false, state: page.state });
	}
	async function arrange(next: LayoutId) {
		layout = next;
		remember();
		await tick();
		scrollTo({ top: 0, behavior: 'instant' });
	}
</script>

<svelte:head>
	<title>Homepage preview · {name} · {choice.design.name}</title>
</svelte:head>

<Switcher
	bind:this={dock}
	{layout}
	{choice}
	onlayout={arrange}
	onchoice={(next) => {
		tried = undefined;
		picked = next;
		remember();
	}}
	ontry={(next) => (tried = next)}
/>
<!-- A fresh canvas for each layout or case study, without resetting the style dock. -->
{#key project ?? layout}
	<Preview {layout} choice={shown} onedit={() => dock.edit()} />
{/key}
