<script module lang="ts">
	// for-my record keys are TIDs.
	const TID = /^[2-7a-j][2-7a-z]{12}$/;
	const QUERY = /[?#].*$/;
	const TRAILING_SLASHES = /\/+$/;
</script>

<script lang="ts">
	import { Input } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { SettingsField } from '#lib/cards/_settings/index.ts';
	import { FOR_MY_COLLECTION } from '#lib/page/cards/for-my/activity.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let { ed, node }: { ed: EditorState; node: PageNode } = $props();

	const uri = $derived(String(ed.settingsOf(node).uri ?? ''));
	// svelte-ignore state_referenced_locally
	let text = $state(uri.split('/').pop() ?? '');
	let error = $state('');

	/** A record key, alone or as the last part of an AT URI or the activity's link in its app. */
	function rkeyOf(value: string) {
		const last = value.trim().replace(QUERY, '').replace(TRAILING_SLASHES, '').split('/').pop();
		return last && TID.test(last) ? last : undefined;
	}

	function apply() {
		const value = text.trim();
		const rkey = value && rkeyOf(value);
		if (value && !rkey) {
			error = 'Paste the activity’s record key or its link.';
			return;
		}
		text = rkey || '';
		error =
			ed.editCard(node, rkey ? { uri: `at://${ed.did}/${FOR_MY_COLLECTION}/${rkey}` } : {}) ?? '';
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
		Leave empty for your latest. To pin one, paste its record key or its link.
	</p>
	{#if error}<p role="alert" class="text-sm text-red-600 dark:text-red-400">{error}</p>{/if}
</SettingsField>
