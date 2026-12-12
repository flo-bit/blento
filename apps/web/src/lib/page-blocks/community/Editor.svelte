<script lang="ts">
	import type { EditorProps } from '../types.ts';
	import CollectionEditor from './CollectionEditor.svelte';
	import NowEditor from './NowEditor.svelte';
	import GuestEditor from './GuestEditor.svelte';
	let props: EditorProps = $props();
	let now: NowEditor | undefined = $state();
	export function editText(id: string) {
		now?.editText(id);
	}
</script>

{#key props.section.id}
	{#if props.kind === 'now'}<NowEditor {...props} bind:this={now} />
	{:else if props.kind === 'guestbook'}<GuestEditor {...props} />
	{:else}<CollectionEditor {...props} />{/if}
{/key}
