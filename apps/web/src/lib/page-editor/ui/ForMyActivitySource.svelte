<script module lang="ts">
	const HANDLE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/i;
</script>

<script lang="ts">
	import { Input } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Handle } from '@atcute/lexicons';
	import { resolveHandle } from '#lib/atproto/methods.ts';
	import { SettingsField } from '#lib/cards/_settings/index.ts';
	import { FOR_MY_COLLECTION } from '#lib/page/cards/for-my/activity.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { DID, parseActivityInput } from '../for-my.ts';

	let { ed, node }: { ed: EditorState; node: PageNode } = $props();

	// svelte-ignore state_referenced_locally
	const initial = ed.settingsOf(node);
	// Your own activities show as their record key, anyone else's in full.
	// svelte-ignore state_referenced_locally
	let text = $state(
		typeof initial.uri === 'string'
			? initial.uri.replace(`at://${ed.did}/${FOR_MY_COLLECTION}/`, '')
			: typeof initial.repo === 'string'
				? initial.repo
				: ''
	);
	let error = $state('');

	async function didOf(account: string) {
		if (DID.test(account)) return account;
		if (!HANDLE.test(account)) return undefined;
		try {
			return (await resolveHandle({ handle: account.toLowerCase() as Handle })) ?? undefined;
		} catch {
			return undefined;
		}
	}

	async function apply() {
		if (!text.trim()) {
			error = ed.editCard(node, {}) ?? '';
			return;
		}
		const { account, rkey } = parseActivityInput(text);
		if (!account && !rkey) {
			error = 'Paste an account, or an activity’s link or record key.';
			return;
		}
		const did = account ? await didOf(account) : ed.did;
		if (!did) {
			error = `Couldn’t find ${account}.`;
			return;
		}
		const settings = rkey
			? { uri: `at://${did}/${FOR_MY_COLLECTION}/${rkey}` }
			: did === ed.did
				? {}
				: { repo: did };
		error = ed.editCard(node, settings) ?? '';
	}
</script>

<SettingsField label="Activity">
	<Input
		bind:value={text}
		placeholder="Latest"
		aria-describedby="for-my-activity-help"
		onchange={apply}
		onkeydown={(event) => event.key === 'Enter' && apply()}
	/>
	<p id="for-my-activity-help" class="text-xs opacity-70">
		Leave empty for your latest. Paste an account for its latest, or an activity’s link or record
		key to pin it.
	</p>
	{#if error}<p role="alert" class="text-sm text-red-600 dark:text-red-400">{error}</p>{/if}
</SettingsField>
