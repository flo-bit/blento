<script lang="ts">
	import EditableWebsite from '#lib/website/edit/EditableWebsite.svelte';
	import PageEditor from '#lib/page-editor/PageEditor.svelte';
	let { data } = $props();
</script>

{#if data.v3}
	<PageEditor {data} v3={data.v3} />
{:else}
	<EditableWebsite {data} />
{/if}
