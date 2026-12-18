<script lang="ts">
	import Edit from '../../src/routes/[[actor=actor]]/(pages)/edit/+page.svelte';
	import { guestData } from '#lib/page-editor/guest.ts';
	import { blankDocument } from '@atmo-dev/kit/page-editor/core';
	const owner = new URLSearchParams(location.search).get('owner') || 'alice';
	const did = `did:example:${owner}`;
	const handle = `${owner}.example`;
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const data = {
		...guestData,
		did,
		handle,
		authDid: did,
		profile: { did, handle },
		v3: { doc, views: {}, base: '', write: true, offerBlento: !location.search.includes('removed') }
	};
</script>

<Edit {data} />
