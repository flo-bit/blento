<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
	import PageEditor from './PageEditor.svelte';

	let { data, v3 }: ComponentProps<typeof PageEditor> = $props();
	// Registration changes are immediate, even when their draft edits are discarded.
	let published = $state.raw<{ doc: PageDocument; address: string }>();
</script>

<!-- Replace the entire editing session, including history, pending media callbacks,
     local previews and the retired draft store, without a second network load. -->
{#key published}
	<PageEditor
		data={published ? { ...data, canonicalUrl: published.address } : data}
		v3={published
			? {
					...v3,
					doc: published.doc,
					views: {},
					refreshOnOpen: true,
					review: undefined,
					transfer: 'skip',
					choseBlank: false,
					offerBlento: false
				}
			: v3}
		ondiscard={(doc, address) => (published = { doc, address })}
	/>
{/key}
