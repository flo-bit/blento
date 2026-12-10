<script lang="ts">
	import EditableWebsite from '#lib/website/edit/EditableWebsite.svelte';
	import SiteEditor from '#lib/atmo/editor/SiteEditor.svelte';
	import PageEditor from '#lib/page-editor/PageEditor.svelte';
	let { data } = $props();
</script>

<!-- v3 (PUBLIC_EDITOR=v3), the page.atmo editor (PUBLIC_EDITOR=atmo, or ?editor=atmo), else the legacy one. -->
{#if data.v3}
	<PageEditor {data} v3={data.v3} />
{:else if data.editor && data.atmo}
	<SiteEditor data={{ ...data, editor: data.editor, atmo: data.atmo }} />
{:else}
	<EditableWebsite {data} />
{/if}
