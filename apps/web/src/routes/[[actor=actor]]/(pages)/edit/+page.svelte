<script lang="ts">
	import EditableWebsite from '#lib/website/edit/EditableWebsite.svelte';
	import SiteEditor from '#lib/atmo/editor/SiteEditor.svelte';
	let { data } = $props();
</script>

<!-- The page.atmo editor when the server loaded its document (PUBLIC_EDITOR=atmo), else the legacy one. -->
{#if data.editor && data.atmo}
	<SiteEditor data={{ ...data, editor: data.editor, atmo: data.atmo }} />
{:else}
	<EditableWebsite {data} />
{/if}
