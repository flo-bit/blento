<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { ArrowRight, Check, Eye, Globe, Palette, Shapes, Layers } from '@sketchyicons/svelte';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		guest,
		styled,
		previewed,
		go
	}: {
		ed: EditorState;
		guest: boolean;
		styled: boolean;
		previewed: boolean;
		go: (step: 'card' | 'style' | 'preview' | 'structure' | 'publish') => void;
	} = $props();
	const steps = $derived([
		{
			id: 'card',
			title: ed.canInsertCard ? 'Add a card' : 'Edit a section',
			icon: Shapes,
			done: ed.content.some((s) => s.children?.length),
			hint: ed.canInsertCard
				? 'Choose a card or paste a link. Drag to reorder. In Grid, you can resize cards too.'
				: 'Edit right on the page. Select a section in the outline to change its style.'
		},
		{
			id: 'style',
			title: 'Find your look',
			icon: Palette,
			done: styled,
			hint: 'Try a theme and pick a color. Undo works here, too.'
		},
		{
			id: 'structure',
			title: 'Organize your page',
			icon: Layers,
			done: ed.several || ed.pages.length > 1,
			hint: ed.several
				? 'Choose Add → Sections to stack layouts. Use the dots to style, move or duplicate a section.'
				: 'Simple keeps one layout per page. Switch to Advanced in Sections to combine layouts.'
		},
		{
			id: 'preview',
			title: 'Check both sizes',
			icon: Eye,
			done: previewed,
			hint: 'Switch between phone and desktop in Preview to see both layouts.'
		},
		{
			id: 'publish',
			title: guest ? 'Sign in to publish' : 'Publish your page',
			icon: Globe,
			done: !!ed.doc.site.cid,
			hint: guest
				? 'Your draft stays in this browser until you sign in.'
				: 'Publish makes your changes public. Only do this when you’re ready.'
		}
	] as const);
</script>

<div class="grid gap-1">
	{#each steps as step (step.id)}
		<button
			type="button"
			class="hover:bg-base-100 dark:hover:bg-base-700 flex cursor-pointer items-start gap-3 rounded-xl p-2.5 text-left"
			onclick={() => go(step.id === 'card' && !ed.canInsertCard ? 'structure' : step.id)}
		>
			<Icon
				img={step.done ? Check : step.icon}
				size={19}
				class="text-accent-600 dark:text-accent-400 mt-0.5 shrink-0"
			/>
			<span class="flex-1">
				<span class="block text-sm font-medium">{step.title}</span><span
					class="text-base-600 dark:text-base-400 mt-1 block text-xs leading-relaxed"
				>
					{step.hint}
				</span>
			</span>
			<Icon img={ArrowRight} size={16} class="mt-1 shrink-0 opacity-50" />
		</button>
	{/each}
</div>
