<script lang="ts">
	import { tick } from 'svelte';
	import { navPage, moveNavigation, renameNavigation } from '@atmo-dev/kit/page-editor/core';
	import { safeLinkHref } from '@atmo-dev/kit/urls';
	import type { EditorState } from '../editor.svelte.ts';

	let { ed, class: className }: { ed: EditorState; class?: string } = $props();
	let renaming = $state<number>();
	let input = $state<HTMLInputElement>();
	$effect(() => {
		input?.focus({ preventScroll: true });
		input?.select();
	});
</script>

<nav aria-label="Pages" class={className}>
	{#each ed.menu as item, i (i)}
		{@const target = navPage(ed.doc, item)}
		{@const current = target?.rkey === ed.open}
		{@const followsTitle = target && item.label === ed.defaultMenuLabel(target)}
		{#if renaming === i && !ed.preview}
			<input
				bind:this={input}
				aria-label={followsTitle ? 'Page name' : target ? 'Menu label' : 'Link name'}
				data-commit-on-blur
				class="field-sizing-content max-w-full min-w-14 rounded-sm border-none bg-transparent p-0 outline-offset-2"
				value={item.label}
				maxlength={64}
				onblur={(event) => {
					const title = event.currentTarget.value.trim();
					if (renaming === i && title && title !== item.label) {
						if (target && followsTitle) ed.rename(target, title);
						else ed.edit((draft) => renameNavigation(draft, i, title));
					}
					renaming = undefined;
				}}
				onkeydown={(event) => {
					if (event.isComposing) return;
					const save = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's';
					if (event.key === 'Escape' || event.key === 'Enter' || save) {
						event.preventDefault();
						event.stopPropagation();
						if (event.key === 'Escape') renaming = undefined;
						event.currentTarget.blur();
					}
				}}
			/>
		{:else if !target && ed.preview}
			{#if /^https?:\/\//.test(item.uri)}
				<a href={safeLinkHref(item.uri)} target="_blank" rel="noopener noreferrer">{item.label}</a>
			{/if}
		{:else}
			<button
				type="button"
				aria-current={current ? 'page' : undefined}
				title={!ed.preview && (current || !target) ? 'Double-click to rename' : undefined}
				ondblclick={() => {
					if (!ed.preview && (current || !target)) renaming = i;
				}}
				onkeydown={async (event) => {
					if (ed.preview) return;
					if (event.key === 'F2') {
						event.preventDefault();
						renaming = i;
					}
					const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
					if (!ed.contentOnly && event.altKey && by) {
						event.preventDefault();
						event.stopPropagation();
						const nav = event.currentTarget.parentElement;
						const to = i + by;
						if (to < 0 || to >= ed.menu.length) return;
						if (!ed.edit((draft) => moveNavigation(draft, i, to))) return;
						await tick();
						(nav?.children[to] as HTMLElement | undefined)?.focus();
					}
				}}
				class={className
					? [
							'min-w-0 cursor-pointer text-left wrap-anywhere transition-colors',
							current
								? 'text-accent-600 dark:text-accent-400'
								: 'text-base-600 hover:text-base-900 dark:text-base-400 dark:hover:text-base-50'
						]
					: undefined}
				onclick={(event) => {
					event.stopPropagation();
					if (!target) renaming = i;
					else if (!current) ed.openPage(target.rkey);
				}}
			>
				{item.label}{!target ? ' ↗' : ''}
			</button>
		{/if}
	{/each}
</nav>
