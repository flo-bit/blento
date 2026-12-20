<script lang="ts">
	import { Button, Icon } from '@atmo-dev/kit';
	import { Plus } from '@sketchyicons/svelte';
	import type { AddKind } from '../editor.svelte.ts';
	import FloatingControl from './FloatingControl.svelte';
	let {
		ref = $bindable(null),
		active,
		onchoose,
		onclose
	}: {
		ref?: HTMLButtonElement | null;
		active: boolean;
		onchoose: (kind: AddKind) => void;
		onclose: () => void;
	} = $props();
	let expanded = $derived(active);
</script>

<FloatingControl {expanded}>
	<Button
		bind:ref
		data-plus
		aria-label={expanded ? 'Close' : 'Add'}
		aria-expanded={expanded}
		title={expanded ? 'Close' : 'Add'}
		class="size-11 min-w-0 touch-manipulation rounded-full! p-0 shadow-[0_4px_12px_#0002,0_10px_28px_#0001] motion-safe:transition-transform motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-95"
		onclick={() => {
			if (active) onclose();
			else onchoose('elements');
		}}
	>
		<Icon
			img={Plus}
			size={21}
			class={[
				'transition-transform duration-150 motion-reduce:transition-none',
				expanded && 'rotate-45'
			]}
		/>
	</Button>
</FloatingControl>
