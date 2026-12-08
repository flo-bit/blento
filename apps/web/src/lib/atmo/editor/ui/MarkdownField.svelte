<script lang="ts">
	/**
	 * Markdown edited as formatted text: headings, lists, quotes, code, links. Markdown shortcuts
	 * work as typed (`## `, `- `, `**bold**`). Reports markdown on every change, and only then: a
	 * text that is opened and not edited is never rewritten.
	 */
	import { onDestroy, onMount } from 'svelte';
	import { Editor } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import Placeholder from '@tiptap/extension-placeholder';
	import { marked } from 'marked';
	import TurndownService from 'turndown';

	let {
		value,
		onchange,
		placeholder = '',
		label
	}: {
		value: string;
		onchange: (markdown: string) => void;
		placeholder?: string;
		/** For screen readers. */
		label: string;
	} = $props();

	let element: HTMLElement | undefined = $state();
	let editor: Editor | null = null;

	const turndown = new TurndownService({
		headingStyle: 'atx',
		bulletListMarker: '-',
		codeBlockStyle: 'fenced',
		emDelimiter: '*'
	});

	onMount(async () => {
		if (!element) return;
		const html = await marked.parse(value ?? '');
		editor = new Editor({
			element,
			extensions: [
				StarterKit.configure({
					heading: { levels: [1, 2, 3, 4] },
					dropcursor: false,
					link: { openOnClick: false }
				}),
				...(placeholder ? [Placeholder.configure({ placeholder })] : [])
			],
			content: html,
			editorProps: {
				attributes: {
					class: 'outline-none w-full min-h-[1.5em]',
					role: 'textbox',
					'aria-multiline': 'true',
					'aria-label': label
				}
			},
			onUpdate: () => {
				if (editor) onchange(turndown.turndown(editor.getHTML()));
			}
		});
	});

	onDestroy(() => editor?.destroy());
</script>

<div class="w-full cursor-text" bind:this={element}></div>

<style>
	div :global(.tiptap p.is-editor-empty:first-child::before) {
		color: var(--color-base-400);
		content: attr(data-placeholder);
		float: left;
		height: 0;
		pointer-events: none;
	}
</style>
