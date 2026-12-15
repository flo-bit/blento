<script lang="ts">
	import { Button, Input } from '@atmo-dev/kit';
	import { lookKey } from '#lib/page/social.ts';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { cardLooks, eligibleLooks, explicitLook, inheritedLook } from '#lib/page/look.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import LookPicker from './LookPicker.svelte';

	let { ed, node }: { ed: EditorState; node: PageNode } = $props();
	const cardType = $derived(lookKey(node, ed.typeOf(node)?.cardType) ?? '');
	const href = $derived(cardType === 'link' ? ed.settingsOf(node).href : undefined);
	const choices = $derived(eligibleLooks(cardType, href));
	const value = $derived(explicitLook(node.style));
	const selected = $derived(choices.find((choice) => choice.id === value));
	const page = $derived(ed.page.value.theme);
	const inherited = $derived(
		inheritedLook(cardType, { page, site: ed.doc.site.value.theme }, href, node.style)
	);
	const resolved = $derived(value === undefined ? inherited : value);
</script>

{#if choices.length}
	<div class="grid min-w-0 gap-1.5">
		{#if cardType !== 'button'}<span class="text-sm font-medium">Look</span>{/if}
		<LookPicker
			{cardType}
			{choices}
			{value}
			inherit={`Default (${choices.find((choice) => choice.id === inherited)?.name})`}
			onchange={(id) => ed.setLook(node, id)}
		/>
		{#if selected && selected.id !== cardLooks(page)[cardType]}
			<Button
				size="sm"
				variant="ghost"
				onclick={() => ed.setDefaultLook('page', cardType, selected?.id)}
			>
				Set as page default
			</Button>
		{/if}
		{#if cardType === 'bigsocial' && (resolved === 'profile' || resolved === 'signature') && node.content?.$type === 'page.atmo.content#link'}
			<label class="grid gap-1 text-sm font-medium">
				Display name or handle
				<Input
					maxlength={300}
					placeholder="Optional"
					value={node.content.title ?? ''}
					oninput={(event) => {
						const error = ed.editCard(node, { title: event.currentTarget.value });
						if (error) ed.say(error);
					}}
				/>
			</label>
		{/if}
	</div>
{/if}
