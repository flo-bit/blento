<script lang="ts">
	/**
	 * Markdown edited as formatted text: headings, lists, quotes, code, links. Markdown shortcuts
	 * work as typed (`## `, `- `, `**bold**`), and a small menu over selected text sets bold,
	 * italic, a heading or a link. Reports markdown on every change, and only then: a text that is
	 * opened and not edited is never rewritten.
	 *
	 * Markdown this field cannot show (an image, a table, raw HTML, a deep heading) would be lost
	 * on the first keystroke; such a text is edited as plain markdown instead.
	 *
	 * Moves to `@atmo-dev/kit/page-editor` with the v3 UI (spec §4.5).
	 */
	import { onDestroy, onMount } from 'svelte';
	import { Editor } from '@tiptap/core';
	import { Selection } from '@tiptap/pm/state';
	import StarterKit from '@tiptap/starter-kit';
	import Placeholder from '@tiptap/extension-placeholder';
	import BubbleMenu from '@tiptap/extension-bubble-menu';
	import { toUri } from '@atmo-dev/kit/page';
	import { fitsRichEditor, toHtml, toMarkdown } from '../markdown.ts';

	let {
		value,
		onchange,
		placeholder = '',
		label,
		focus = false,
		hit,
		onexit
	}: {
		value: string;
		onchange: (markdown: string) => void;
		placeholder?: string;
		/** For screen readers. */
		label: string;
		/** Puts the cursor at the end once it runs. */
		focus?: boolean;
		/** Pointer location on the rendered text, before the editor mounted. */
		hit?: { left: number; top: number };
		/** Escape, or the focus left the field. */
		onexit?: (reason: 'escape' | 'blur') => void;
	} = $props();

	let element: HTMLElement | undefined = $state();
	let menu: HTMLElement | undefined = $state();
	let editor: Editor | null = null;
	let source = $state<HTMLTextAreaElement>();
	// Until the editor runs in the browser: the text as it will look.
	let mounted = $state(false);
	// svelte-ignore state_referenced_locally
	const initial = toHtml(value ?? '');
	// svelte-ignore state_referenced_locally
	let plain = $state(value ?? '');
	let asMarkdown = $state(false);

	// What the menu shows as on.
	let marks = $state({ bold: false, italic: false, heading: false, link: false });
	let linking = $state(false);
	let linkDraft = $state('');

	function readMarks() {
		if (!editor) return;
		marks = {
			bold: editor.isActive('bold'),
			italic: editor.isActive('italic'),
			heading: editor.isActive('heading'),
			link: editor.isActive('link')
		};
	}

	function applyLink(event: SubmitEvent) {
		event.preventDefault();
		if (!editor) return;
		const uri = linkDraft.trim() ? toUri(linkDraft.trim()) : null;
		const chain = editor.chain().focus().extendMarkRange('link');
		if (uri) chain.setLink({ href: uri }).run();
		else chain.unsetLink().run();
		linking = false;
		linkDraft = '';
	}

	onMount(() => {
		if (!element) return;
		if (!fitsRichEditor(value ?? '')) {
			asMarkdown = true;
			mounted = true;
			return;
		}
		editor = new Editor({
			element,
			extensions: [
				StarterKit.configure({
					heading: { levels: [1, 2, 3, 4] },
					dropcursor: false,
					link: { openOnClick: false }
				}),
				...(placeholder ? [Placeholder.configure({ placeholder })] : []),
				...(menu
					? [
							BubbleMenu.configure({
								element: menu,
								shouldShow: ({ editor, state }) =>
									editor.isEditable && (!state.selection.empty || linking)
							})
						]
					: [])
			],
			content: initial,
			editorProps: {
				attributes: {
					class: 'outline-none w-full min-h-[1lh]',
					role: 'textbox',
					'aria-multiline': 'true',
					'aria-label': label
				}
			},
			onSelectionUpdate: readMarks,
			onBlur: ({ event }) => {
				// The format menu keeps the field open.
				if (menu?.contains(event.relatedTarget as Node)) return;
				onexit?.('blur');
			},
			onUpdate: () => {
				readMarks();
				if (editor) onchange(toMarkdown(editor.getHTML()));
			}
		});
		mounted = true;
	});

	// Focus as soon as the mounted field is visible. In async Svelte, tick() can
	// wait until the next frame and lose the first keystroke or tap activation.
	$effect(() => {
		if (!mounted) return;
		queueMicrotask(() => {
			if (!focus) return;
			if (source) {
				source.focus({ preventScroll: true });
				source.setSelectionRange(plain.length, plain.length);
			} else if (editor && !editor.isDestroyed) {
				const pos = hit && editor.view.posAtCoords(hit)?.pos;
				editor.commands.setTextSelection(pos ?? Selection.atEnd(editor.state.doc).to);
				editor.view.focus();
			}
		});
	});

	onDestroy(() => editor?.destroy());

	const tool =
		'text-base-700 dark:text-base-200 hover:bg-base-200 dark:hover:bg-base-800 flex h-7 min-w-7 cursor-pointer items-center justify-center rounded-lg px-1.5 text-sm';
	const on = 'bg-base-200 dark:bg-base-800 text-base-950 dark:text-base-50';
</script>

{#if asMarkdown}
	<textarea
		aria-label={label}
		class="text-base-900 dark:text-base-50 placeholder:text-base-400 field-sizing-content w-full resize-none bg-transparent font-mono text-sm outline-none"
		{placeholder}
		bind:this={source}
		bind:value={plain}
		oninput={(event) => onchange(event.currentTarget.value)}
		onblur={() => onexit?.('blur')}
		onkeydown={(event) => {
			if (event.key !== 'Escape' || event.isComposing) return;
			event.stopPropagation();
			if (onexit) onexit('escape');
			else event.currentTarget.blur();
		}}></textarea>
{:else}
	{#if !mounted}
		<div class="w-full">{@html initial}</div>
	{/if}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class={['w-full cursor-text', !mounted && 'hidden']}
		bind:this={element}
		onkeydown={(event) => {
			if (event.key !== 'Escape' || event.isComposing) return;
			event.stopPropagation();
			if (onexit) onexit('escape');
			else editor?.view.dom.blur();
		}}
	></div>
{/if}

<!-- Over selected text: bold, italic, a heading, a link. Kept in the DOM for the bubble menu
     until the field knows which editor it is; the plain field has none. -->
<div
	hidden={asMarkdown}
	bind:this={menu}
	role="toolbar"
	aria-label="Format"
	class="bg-base-50 dark:bg-base-900 border-base-200 dark:border-base-800 not-prose absolute z-30 flex items-center gap-0.5 rounded-xl border p-0.5 shadow-md"
	style="visibility: hidden"
>
	{#if linking}
		<form class="flex items-center gap-1" onsubmit={applyLink}>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				class="w-48 bg-transparent px-2 py-1 text-sm outline-none"
				placeholder="Paste a link"
				aria-label="Link"
				autofocus
				bind:value={linkDraft}
				onkeydown={(event) => {
					if (event.key === 'Escape') {
						linking = false;
						editor?.commands.focus();
					}
				}}
			/>
			<button type="submit" class={tool}>{linkDraft.trim() ? 'Add' : 'Remove'}</button>
		</form>
	{:else}
		<button
			type="button"
			class={[tool, 'font-bold', marks.bold && on]}
			aria-label="Bold"
			aria-pressed={marks.bold}
			onclick={() => editor?.chain().focus().toggleBold().run()}
		>
			B
		</button>
		<button
			type="button"
			class={[tool, 'italic', marks.italic && on]}
			aria-label="Italic"
			aria-pressed={marks.italic}
			onclick={() => editor?.chain().focus().toggleItalic().run()}
		>
			I
		</button>
		<button
			type="button"
			class={[tool, 'font-semibold', marks.heading && on]}
			aria-label="Heading"
			aria-pressed={marks.heading}
			onclick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
		>
			H
		</button>
		<button
			type="button"
			class={[tool, 'underline underline-offset-2', marks.link && on]}
			aria-label="Link"
			aria-pressed={marks.link}
			onclick={() => {
				linkDraft = (editor?.getAttributes('link').href as string | undefined) ?? '';
				linking = true;
			}}
		>
			Link
		</button>
	{/if}
</div>

<style>
	/* Typography normally resets these on direct children of .prose. While
	   editing, the content is nested under Tiptap instead. */
	div :global(.tiptap > :first-child) {
		margin-top: 0;
	}
	div :global(.tiptap > :last-child) {
		margin-bottom: 0;
	}
	div :global(.tiptap p.is-editor-empty:first-child::before) {
		color: var(--color-base-400);
		content: attr(data-placeholder);
		float: left;
		height: 0;
		pointer-events: none;
	}
</style>
