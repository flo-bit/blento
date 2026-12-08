<script lang="ts">
	/** A text section: its markdown, edited in place as formatted text. */
	import Prose from '#lib/components/site/Prose.svelte';
	import type { SectionEditorProps } from '../sections.ts';
	import { isMarkdown, readText, writeText } from '../text.ts';
	import MarkdownField from '../ui/MarkdownField.svelte';

	let { node, onchange, onactivate }: SectionEditorProps = $props();

	// svelte-ignore state_referenced_locally
	let text = $state(readText(node));
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div id={node.id} data-section-editor="text" onfocusin={onactivate}>
	{#if isMarkdown(node)}
		<Prose size="md">
			<MarkdownField
				value={text}
				label="Text"
				placeholder="Write something…"
				onchange={(markdown) => {
					writeText(node, markdown);
					onchange();
				}}
			/>
		</Prose>
	{:else}
		<textarea
			aria-label="Text"
			class="text-base-900 dark:text-base-50 placeholder:text-base-400 field-sizing-content w-full resize-none bg-transparent text-base outline-none"
			placeholder="Write something…"
			bind:value={text}
			oninput={() => {
				writeText(node, text);
				onchange();
			}}
		></textarea>
	{/if}
</div>
