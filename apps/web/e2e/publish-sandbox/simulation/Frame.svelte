<script lang="ts">
	import OwnerEditor from '#lib/page-editor/OwnerEditor.svelte';
	import Site from '#lib/atmo/view/Site.svelte';
	import { guestData } from '#lib/page-editor/guest.ts';
	import { loadStored } from '#lib/page-editor/reload.ts';
	import {
		bindingView,
		feedTitle,
		feedView,
		photoLimit,
		postCarousel,
		readFeed,
		writingLayout
	} from '#lib/page/feed.ts';
	import { leaves } from '#lib/page/layout.ts';
	import { previewSession } from '#lib/page-editor/live.ts';
	import { repo } from '../repo.ts';
	import { published } from '../published.ts';
	import { data, identity, did, handle, editor, site } from './session.ts';
	import { prepare } from './document.ts';
	import { pds, profile } from './offline.ts';
	import type { PageNode } from '@atmo-dev/kit/page';
	async function open() {
		const base = await prepare(data!, identity!.mode);
		const doc = await loadStored(repo.host(), base.doc);
		if (location.pathname === editor)
			return { doc, review: doc.origin === 'legacy' && 'review' in base ? base.review : false };
		const shown = published(doc, location.pathname);
		if (shown) {
			shown.data.profile = { ...shown.data.profile, ...profile };
			const load = previewSession(did);
			const nodes = new Map<string, PageNode>();
			function walk(children: PageNode[]) {
				for (const node of children) {
					nodes.set(node.id, node);
					if (Array.isArray(node.children)) walk(node.children as PageNode[]);
				}
			}
			const path = location.pathname.slice(site.length) || '/';
			walk(
				((doc.pages.find((page) => page.value.path === path) ?? doc.pages[0]).value
					.sections as PageNode[]) ?? []
			);
			for (const leaf of leaves(shown.view.sections)) {
				const node = nodes.get(leaf.id);
				const feed = node && readFeed(node);
				if (!node || !feed) continue;
				const binding = bindingView(node);
				const result = await load(feed, binding === 'compact');
				leaf.body =
					result.state === 'failed' && !result.entries.length
						? { kind: 'fallback', title: feedTitle(feed), description: 'Preview unavailable.' }
						: {
								kind: 'list',
								entries: result.entries,
								view: feedView(feed.presentation, binding),
								writing: writingLayout(feed),
								photoLimit: photoLimit(feed),
								postCarousel: postCarousel(feed, did)
							};
			}
		}
		return { shown };
	}
</script>

{#await open() then result}
	{#if result.doc}
		<OwnerEditor
			data={{ ...guestData, did, handle, profile, authDid: did }}
			v3={{
				doc: result.doc,
				review: result.review,
				transfer: 'skip',
				choseBlank: result.doc.origin === 'blank',
				offerBlento: !!data?.collections.some((name) => name.startsWith('app.blento.')),
				views: {},
				base: site,
				write: true,
				pds
			}}
		/>
	{:else if result.shown}<Site {...result.shown} />
	{:else}<p class="p-8 text-center">No local publication yet.</p>{/if}
{:catch}
	<p role="alert" class="p-8 text-center">Could not open this local page.</p>
{/await}
