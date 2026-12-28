<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { takeStarter } from '#lib/home/iterations/intent.ts';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import OwnerEditor from '#lib/page-editor/OwnerEditor.svelte';
	import BlentoChoice from '#lib/page-editor/BlentoChoice.svelte';
	import { takePublish } from '#lib/page-editor/publish-intent.ts';
	let { data } = $props();
	// Capture the click before the asynchronous Blento and local-draft checks.
	const starterIntent = untrack(() => (data.authDid ? takeStarter(data.authDid) : undefined));
	let intent = $state<{ did: string; revision?: string }>();
	onMount(() => {
		const did = data.authDid;
		if (!did) return;
		const revision = takePublish(location.hash, did);
		if (location.hash.startsWith('#publish='))
			replaceState(location.pathname + location.search, page.state);
		intent = { did, revision };
	});
</script>

{#if data.v3 && data.authDid === data.v3.doc.did}
	{#key data.v3.doc.did}
		{#if data.v3.doc.origin === 'blank'}
			{#if intent}
				<BlentoChoice
					doc={data.v3.doc}
					handle={data.handle}
					write={data.v3.write}
					offer={!!data.v3.offerBlento}
					revision={intent.did === data.authDid ? intent.revision : undefined}
				>
					{#snippet editor(doc, review, transfer, choseBlank)}
						<OwnerEditor
							{data}
							v3={{
								...data.v3!,
								doc,
								review,
								transfer,
								choseBlank,
								starterIntent: transfer === 'ask' ? starterIntent : undefined
							}}
						/>
					{/snippet}
				</BlentoChoice>
			{/if}
		{:else}
			<OwnerEditor {data} v3={data.v3} />
		{/if}
	{/key}
{/if}
