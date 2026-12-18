<script lang="ts">
	import PageEditor from '#lib/page-editor/PageEditor.svelte';
	import BlentoChoice from '#lib/page-editor/BlentoChoice.svelte';
	let { data } = $props();
</script>

{#if data.v3 && data.authDid === data.v3.doc.did}
	{#key data.v3.doc.did}
		{#if data.v3.doc.origin === 'blank'}
			<BlentoChoice
				doc={data.v3.doc}
				handle={data.handle}
				write={data.v3.write}
				offer={!!data.v3.offerBlento}
			>
				{#snippet editor(doc, review)}
					<PageEditor {data} v3={{ ...data.v3!, doc, review }} />
				{/snippet}
			</BlentoChoice>
		{:else}
			<PageEditor {data} v3={data.v3} />
		{/if}
	{/key}
{/if}
