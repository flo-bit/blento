<script lang="ts">
	import type { EditorProps } from '../types.ts';
	import type { PageNode } from '@atmo-dev/kit/page';
	import View from './View.svelte';
	let { ed, section, leaves, kind, options }: EditorProps = $props();
	const items = $derived((section.children ?? []).flatMap((node) => leaves.get(node.id) ?? []));
	function change(index: number, text: string) {
		const children = [...(section.children ?? [])];
		while (children.length <= index)
			children.push({
				id: `line-${crypto.randomUUID()}`,
				kind: 'leaf',
				content: { $type: 'page.atmo.content#text', text: '' }
			});
		const line = children[index];
		if (line.content?.$type !== 'page.atmo.content#text') return;
		children[index] = { ...line, content: { ...line.content, text } } as PageNode;
		ed.replaceBlock({ ...section, children }, undefined, `line:${index}`);
	}
</script>

<View {kind} {items} {options} id={section.id} isMobile={ed.arrangement === 'default'}>
	{#snippet field(index, value, placeholder)}
		<span class="grid">
			<span
				class="invisible col-start-1 row-start-1 wrap-anywhere whitespace-pre-wrap"
				aria-hidden="true"
			>
				{value || placeholder}&#8203;
			</span>
			<textarea
				class="inline-copy col-start-1 row-start-1 size-full min-w-0 resize-none overflow-hidden border-0 bg-transparent p-0 text-inherit shadow-none outline-none placeholder:opacity-50 focus:ring-0"
				style="font:inherit;text-align:inherit;letter-spacing:inherit;overflow-wrap:anywhere"
				rows="1"
				maxlength="1800"
				aria-label={index ? 'Attribution' : 'Quote'}
				{value}
				{placeholder}
				oninput={(event) => change(index, event.currentTarget.value)}></textarea>
		</span>
	{/snippet}
</View>
