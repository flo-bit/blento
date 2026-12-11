<script lang="ts">
	// A links column: one element per row, as the published page draws it. Rows are reordered by
	// their handle or with the arrow keys; the dashed row adds one.
	import { Icon } from '@atmo-dev/kit';
	import { Ellipsis, GripVertical, Plus } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Leaf as LeafView } from '#lib/page/types.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import Leaf from './Leaf.svelte';
	import { kindOf, type Cell } from '../document.ts';
	import { dragReorder } from './reorder.ts';

	let {
		ed,
		section,
		leaves,
		touch,
		onslot,
		onkey
	}: {
		ed: EditorState;
		section: PageNode;
		leaves: Map<string, LeafView | null>;
		touch: boolean;
		onslot: (section: PageNode, cell: Cell) => void;
		onkey: (event: KeyboardEvent, node: PageNode) => boolean;
	} = $props();

	let rows = $derived(section.children ?? []);
	let views = $state<Record<string, Leaf>>({});
	const handle =
		'absolute z-10 grid size-8 place-items-center rounded-full border border-base-300 bg-base-50 text-base-950 dark:border-base-700 dark:bg-base-900 dark:text-base-50';

	function keys(event: KeyboardEvent, node: PageNode) {
		if (event.target !== event.currentTarget || onkey(event, node)) return;
		const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!by || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		ed.moveChild(node, by);
		requestAnimationFrame(() =>
			document.querySelector<HTMLElement>(`[data-node="${node.id}"]`)?.focus()
		);
	}
	export function editText(id: string) {
		views[id]?.edit();
	}
</script>

<div class="mx-auto flex max-w-xl flex-col gap-3">
	{#each rows as node, index (node.id)}
		{@const selected = ed.selected === node.id}
		<div data-row class="group/row relative">
			<span
				aria-hidden="true"
				class={[
					'text-base-500 absolute top-1/2 -left-6 grid h-9 w-5 -translate-y-1/2 cursor-grab touch-none place-items-center',
					!selected && !touch && 'opacity-0 group-hover/row:opacity-100'
				]}
				onpointerdown={(event) =>
					dragReorder(event, index, (_from, to) => {
						const where = ed.find(node.id);
						if (where) ed.moveChild(node, to - where.index);
					})}
			>
				<Icon img={GripVertical} size={16} />
			</span>
			<div
				data-node={node.id}
				role="button"
				tabindex="0"
				aria-pressed={selected}
				aria-label={ed.nameOf(node)}
				class={[
					'rounded-card outline-accent-600 dark:outline-accent-400 relative outline-offset-2 focus-visible:outline-2',
					selected && 'outline-2'
				]}
				onclick={(event) => {
					event.stopPropagation();
					ed.select(node.id);
				}}
				onkeydown={(event) => keys(event, node)}
			>
				<Leaf
					bind:this={views[node.id]}
					{ed}
					{node}
					leaf={leaves.get(node.id) ?? null}
					section={{ kind: kindOf(section) }}
					armed={!touch || selected}
				/>
				{#if selected && !touch && !ed.settingsOpen}
					<button
						type="button"
						aria-label="Settings"
						data-settings-button
						class={[handle, '-top-3 -right-3 cursor-pointer']}
						onclick={(event) => {
							event.stopPropagation();
							ed.settingsOpen = true;
						}}
					>
						<Icon img={Ellipsis} size={15} />
					</button>
				{/if}
			</div>
		</div>
	{/each}
	{#each rows.length ? [0] : [0, 1, 2] as index (index)}
		<button
			type="button"
			data-free
			aria-label="Add here"
			tabindex={index ? -1 : 0}
			class={[
				'rounded-card border-base-400 text-base-500 outline-accent-600 hover:border-accent-600 hover:text-accent-700 dark:border-base-600 dark:text-base-400 dark:outline-accent-400 dark:hover:border-accent-400 dark:hover:text-accent-300 grid h-14 cursor-pointer place-items-center border border-dashed outline-offset-2 focus-visible:outline-2',
				index && 'opacity-50',
				rows.length && !touch && 'opacity-0 hover:opacity-100 focus-visible:opacity-100'
			]}
			onclick={(event) => {
				event.stopPropagation();
				onslot(section, { x: 0, y: 0, width: 1, height: 1 });
			}}
		>
			{#if !index}<span class="flex items-center gap-2 text-sm">
					<Icon img={Plus} size={20} />Add a link
				</span>{/if}
		</button>
	{/each}
</div>
