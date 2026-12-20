<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
	import PageEditor from './PageEditor.svelte';

	let { data, v3 }: ComponentProps<typeof PageEditor> = $props();
	let published = $state.raw<PageDocument>();
</script>

<!-- Replace the entire editing session, including history, pending media callbacks,
     local previews and the retired draft store, without a second network load. -->
{#key published}
	<PageEditor
		{data}
		v3={published
			? { ...v3, doc: published, views: {}, refreshOnOpen: true, review: undefined }
			: v3}
		ondiscard={(doc) => (published = doc)}
	/>
{/key}
