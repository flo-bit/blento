<script lang="ts">
	// Local browser fixture only. No account session, app route or server write access.
	import OwnerEditor from '#lib/page-editor/OwnerEditor.svelte';
	import { guestData } from '#lib/page-editor/guest.ts';
	import { blankDocument, blankSection } from '@atmo-dev/kit/page-editor/core';
	const params = new URLSearchParams(location.search);
	const picker = params.has('picker');
	const did = picker ? 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa' : 'did:example:owner';
	const handle = 'owner.example';
	const data = {
		...guestData,
		did,
		handle,
		authDid: did,
		profile: { did, handle },
		canonicalUrl: 'https://mygarden.atmo.page/'
	};
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	if (!location.search.includes('blank')) {
		doc.origin = 'stored';
		doc.site.cid = 'bafysite';
		doc.site.value.name = 'Garden';
		doc.site.value.canonicalUrl = 'https://mygarden.atmo.page';
		doc.pages[0].cid = 'bafypage';
		doc.pages[0].value.sections = [blankSection('grid', 'grid')];
		if (params.has('legacy')) {
			doc.origin = 'legacy';
			doc.site.cid = doc.pages[0].cid = null;
		}
	}
</script>

<OwnerEditor
	{data}
	v3={{
		doc,
		views: {},
		write: !picker && !params.has('discard'),
		base: '',
		pds: picker ? 'https://pds.example' : undefined
	}}
/>
