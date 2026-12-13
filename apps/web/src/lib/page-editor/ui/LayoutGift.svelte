<script lang="ts">
	import { Button, Modal } from '@atmo-dev/kit';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { readLayout } from '../../page/layout-link.ts';
	import { sections } from '../../page/sections.ts';
	import { useLayout } from '../layout-link.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import SectionSample from './SectionSample.svelte';
	let { ed }: { ed: EditorState } = $props();
	let code = $derived(page.url.hash.startsWith('#layout=') ? page.url.hash.slice(8) : '');
	const layout = $derived(readLayout(code));
	let failed = $state(false);
	function close() {
		code = '';
		void goto('/edit/try', { shallow: true, replace: true, state: page.state });
		failed = false;
	}
	function accept() {
		if (!useLayout(ed, code)) {
			failed = true;
			return;
		}
		close();
	}
</script>

{#if code}
	<Modal
		title={layout ? 'A layout for you' : 'Layout unavailable'}
		bind:open={
			() => true,
			(v) => {
				if (!v) close();
			}
		}
	>
		{#if layout && !failed}
			<div class="flex flex-wrap justify-center gap-2 py-4">
				{#each layout.parts.slice(0, 6) as part, index (index)}
					<div class="grid w-20 gap-1 text-center text-xs">
						<SectionSample kind={part.kind} />{sections[part.kind].name}
					</div>
				{/each}
				{#if layout.parts.length > 6}<span class="self-center text-sm">
						+{layout.parts.length - 6}
					</span>{/if}
			</div>
			<p class="mb-5 text-sm">
				{ed.blank
					? 'Start with the design, then add your own words, links and pictures.'
					: 'Add this layout as a new page. Your current pages and theme stay as they are.'}
			</p>
			<div class="flex justify-end gap-1">
				<Button variant="ghost" onclick={close}>Not now</Button><Button onclick={accept}>
					{ed.blank ? 'Use this layout' : 'Add as new page'}
				</Button>
			</div>
		{:else}
			<p class="mb-4 text-sm">This layout couldn’t be opened. Ask for a new link.</p>
			<Button onclick={close}>Close</Button>
		{/if}
	</Modal>
{/if}
