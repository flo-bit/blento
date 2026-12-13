<script lang="ts">
	import { Icon, Input } from '@atmo-dev/kit';
	import { Link } from '@sketchyicons/svelte';
	import { appLinkUri, toUri, type PageNode } from '@atmo-dev/kit/page';
	import Sheet from '#lib/page-editor/ui/Sheet.svelte';
	import type { EditorState } from '#lib/page-editor/editor.svelte.ts';

	let { ed, node }: { ed: EditorState; node: PageNode } = $props();
	let anchor = $state<HTMLButtonElement>();
	let open = $state(false);
	let address = $state('');
	let error = $state('');
	function apply() {
		const href = toUri(address) ?? (ed.typeOf(node)?.cardType === 'link' && appLinkUri(address));
		const data = ed.settingsOf(node);
		error = !href
			? 'Enter a valid address.'
			: href === data.href
				? ''
				: (ed.editCard(node, { ...data, href }) ?? '');
		return !error;
	}
</script>

<button
	type="button"
	aria-label="Change URL"
	title="Change URL"
	aria-expanded={open}
	bind:this={anchor}
	onclick={() => {
		address = String(ed.settingsOf(node).href ?? '');
		error = '';
		open = !open;
	}}
>
	<Icon img={Link} size={17} />
</button>
<Sheet title="Change URL" {anchor} toggleAnchor bind:open>
	<form
		onsubmit={(e) => {
			e.preventDefault();
			if (apply()) open = false;
		}}
	>
		<Input
			aria-label="URL"
			inputmode="url"
			autocomplete="off"
			autocapitalize="off"
			bind:value={address}
			oninput={() => (error = '')}
			onchange={apply}
		/>
		{#if error}<p role="alert" class="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>{/if}
	</form>
</Sheet>
