<script lang="ts">
	import { tick } from 'svelte';
	import { Icon, Button } from '@atmo-dev/kit';
	import OrderHandle from '#lib/page-editor/ui/OrderHandle.svelte';
	import { Trash2, Ellipsis } from '@sketchyicons/svelte';
	import type { EditorProps } from '../types.ts';
	import type { PageNode } from '@atmo-dev/kit/page';
	import Leaf from '#lib/page-editor/canvas/Leaf.svelte';
	import { controlsFor } from '#lib/page-editor/canvas/controls.ts';
	import Now from './Now.svelte';
	let { ed, section, leaves, options, onslot, onkey }: EditorProps = $props();
	const nodes = $derived(section.children ?? []);
	const items = $derived(nodes.flatMap((n) => leaves.get(n.id) ?? []));
	let root: HTMLDivElement;
	export function editText(id: string) {
		tick().then(() =>
			Array.from(root?.querySelectorAll('textarea') ?? [])
				.find((el) => el.dataset.node === id)
				?.focus()
		);
	}
	function move(from: number, to: number) {
		const source = nodes.findIndex((n) => n.id === items[from].id);
		const target = nodes.findIndex((n) => n.id === items[to].id);
		if (source < 0 || target < 0) return;
		ed.moveChild(nodes[source], target - source);
	}
	function add(title: string) {
		const id = `now-${crypto.randomUUID()}`;
		const node: PageNode = {
			kind: 'leaf',
			id,
			content: { $type: 'page.atmo.content#text', format: 'plain', text: `${title}\n` }
		};
		if (ed.replaceBlock({ ...section, children: [...nodes, node] })) editText(id);
	}
	function update(id: string, title: string, value: string, key: string) {
		const children = nodes.map((n) =>
			n.id === id && n.content?.$type === 'page.atmo.content#text'
				? { ...n, content: { ...n.content, text: `${title}\n${value}` } }
				: n
		);
		ed.replaceBlock({ ...section, children }, undefined, `${id}:${key}`);
	}
</script>

{#snippet actions(node: PageNode)}
	<div class="flex shrink-0 items-center self-start">
		{#if items.length > 1}
			<OrderHandle
				label="entry"
				count={items.length}
				index={items.findIndex((i) => i.id === node.id)}
				onmove={move}
			/>
		{/if}
		<button
			type="button"
			class="grid size-8 place-items-center rounded-full opacity-65 hover:bg-current/10 hover:opacity-100"
			aria-label="Remove entry"
			onclick={() => ed.remove(node.id)}
		>
			<Icon img={Trash2} size={15} />
		</button>
	</div>
{/snippet}
<div bind:this={root} data-community="now">
	<Now {items} {options}>
		{#snippet edit(item, title, value)}
			{@const node = nodes.find((n) => n.id === item.id)}
			<input
				class="topic w-full min-w-0 bg-transparent"
				maxlength="45"
				aria-label="Topic"
				placeholder="Currently"
				value={title}
				oninput={(e) => update(item.id, e.currentTarget.value, value, 'topic')}
			/>
			<div class="entry flex min-w-0 items-center">
				<div class="grid min-w-0 flex-1">
					<span
						aria-hidden="true"
						class="invisible col-start-1 row-start-1 wrap-anywhere whitespace-pre-wrap"
					>
						{value}&#8203;
					</span>
					<textarea
						rows="1"
						class="col-start-1 row-start-1 size-full min-w-0 resize-none overflow-hidden bg-transparent wrap-anywhere"
						style="font:inherit"
						aria-label="Update"
						placeholder="What’s new?"
						maxlength="1200"
						data-node={item.id}
						{value}
						oninput={(e) => update(item.id, title, e.currentTarget.value, 'value')}></textarea>
				</div>
				{#if node}{@render actions(node)}{/if}
			</div>
		{/snippet}
		{#snippet card(item)}
			{@const node = nodes.find((n) => n.id === item.id)}
			{#if node}
				<div data-order-row class="entry flex min-w-0 items-center gap-1">
					<div
						role="button"
						tabindex="0"
						aria-label={ed.nameOf(node)}
						data-node={node.id}
						class="outline-accent-500 min-w-0 flex-1 rounded-xl outline-offset-2"
						class:outline-2={ed.selected === node.id}
						onclick={(e) => {
							e.stopPropagation();
							ed.select(node.id);
						}}
						onkeydown={(e) => {
							if (e.target === e.currentTarget) onkey(e, node);
						}}
					>
						<Leaf {ed} {node} leaf={item} section={{ kind: 'now' }} />
					</div>
					{#if controlsFor(ed.typeOf(node), false).settings}<button
							class:invisible={ed.selected !== node.id}
							type="button"
							data-settings-button
							aria-label="Settings"
							onclick={(e) => {
								e.stopPropagation();
								ed.select(node.id, true);
							}}
						>
							<Icon img={Ellipsis} size={16} />
						</button>{/if}
					{@render actions(node)}
				</div>
			{/if}
		{/snippet}
	</Now>
	<div class="mt-2 flex flex-wrap gap-1">
		{#each items.length ? [''] : ['Reading', 'Listening to', 'Working on', ''] as label (label)}
			<Button size="sm" variant="secondary" onclick={() => add(label)}>
				+ {label || 'Update'}
			</Button>
		{/each}
		<Button
			size="sm"
			variant="ghost"
			data-insertion-trigger
			onclick={(e) => {
				e.stopPropagation();
				onslot(section, { x: 0, y: 0, width: 1, height: 1 });
			}}
		>
			+ Card
		</Button>
	</div>
</div>

<style>
	.topic,
	textarea {
		appearance: none;
		padding: 0;
		border: 0;
		box-shadow: none;
		border-radius: 3px;
		color: inherit;
	}
	.topic:focus,
	textarea:focus {
		outline: 1px solid currentColor;
		outline-offset: 2px;
	}
	.entry button {
		cursor: pointer;
	}
</style>
