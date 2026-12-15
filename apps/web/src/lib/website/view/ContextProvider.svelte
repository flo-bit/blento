<script lang="ts">
	import type { WebsiteData } from '#lib/types.ts';
	import type { Snippet } from 'svelte';
	import {
		setAdditionalUserData,
		setCanEdit,
		setDidContext,
		setHandleContext
	} from '../data/context';
	import { dev } from '$app/env';
	import { user } from '#lib/atproto/index.ts';
	import type { Did, Handle } from '@atcute/lexicons';
	import { setPageHost } from '#lib/page/context.ts';
	import { blentoPageHost } from './pageHost.ts';

	let {
		data,
		children,
		isEditing
	}: {
		data: WebsiteData;
		children: Snippet<[]>;
		isEditing?: boolean;
	} = $props();

	// svelte-ignore state_referenced_locally
	setAdditionalUserData(data.additionalData);

	const canEdit = () =>
		(dev && isEditing === true) ||
		(user.isLoggedIn && user.profile?.did === data.did && isEditing === true);
	setCanEdit(canEdit);

	// svelte-ignore state_referenced_locally
	setDidContext(data.did as Did);
	// svelte-ignore state_referenced_locally
	setHandleContext(data.handle as Handle);
	// svelte-ignore state_referenced_locally
	setPageHost(blentoPageHost(data.did, data.additionalData, canEdit, data.handle));
</script>

{@render children()}
