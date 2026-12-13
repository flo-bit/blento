<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Leaf } from '#lib/page/types.ts';
	import { buttonLeaf, text, type appearance } from './story.ts';
	let {
		rows,
		timeline,
		look,
		field,
		links,
		tools
	}: {
		rows: Leaf[][];
		timeline: boolean;
		look: ReturnType<typeof appearance>;
		field?: Snippet<[number, number, string, string, string]>;
		links: Snippet<[number, Leaf[]]>;
		tools?: Snippet<[number]>;
	} = $props();
	let closed = $state<string[]>([]);
	const entries = $derived(
		field ? (rows.length ? rows : [[]]) : rows.filter((row) => row.some((i) => text(i).trim()))
	);
</script>

{#snippet line(row: number, col: number, value: string, label: string, hint: string)}
	{#if field}{@render field(row, col, value, label, hint)}{:else}{value}{/if}
{/snippet}
{#snippet plus()}
	<span class="cross" aria-hidden="true"></span>
{/snippet}

{#if entries.length}
	<div class="stories" data-story={timeline ? 'timeline' : 'accordion'}>
		{#if timeline}
			<ol>
				{#each entries as row, i (i)}
					{@const fields = row.filter((item) => !buttonLeaf(item))}
					{@const buttons = row.filter(buttonLeaf)}
					<li data-number={look.dots === 'number'} data-order-row={field ? '' : undefined}>
						<span class="dot" aria-hidden="true">{look.dots === 'number' ? i + 1 : ''}</span>
						{#if field || text(fields[0])}<div class="date">
								{@render line(i, 0, text(fields[0]), 'Date', 'When?')}
							</div>{/if}
						<div class="entry">
							{#if field || text(fields[1])}<h3>
									{@render line(i, 1, text(fields[1]), 'Milestone', 'Add a milestone')}
								</h3>{/if}
							{#if field || text(fields[2])}<p>
									{@render line(i, 2, text(fields[2]), 'Details', 'What happened?')}
								</p>{/if}
							{#if field || buttons.length}<div class="links">{@render links(i, buttons)}</div>{/if}
							{#if tools}{@render tools(i)}{/if}
						</div>
					</li>
				{/each}
			</ol>
		{:else}
			{#each entries as row, i (i)}
				{@const question = text(row[0])}
				{@const answer = text(row[1])}
				{#if field}
					{@const id = row[0]?.id ?? ''}
					{@const open = !closed.includes(id)}
					<div class="question" data-order-row>
						<div class="prompt">
							<div class="label">{@render line(i, 0, question, 'Question', 'Ask a question…')}</div>
							{@render tools?.(i)}
							<button
								class="toggle"
								type="button"
								aria-label={open ? 'Collapse answer' : 'Expand answer'}
								aria-expanded={open}
								onclick={() => (closed = open ? [...closed, id] : closed.filter((k) => k !== id))}
							>
								{@render plus()}
							</button>
						</div>
						{#if open}<p>{@render line(i, 1, answer, 'Answer', 'Write an answer…')}</p>{/if}
					</div>
				{:else if question.trim() && answer.trim()}
					<details open={i === 0 && look.expanded}>
						<summary><span class="label">{question}</span>{@render plus()}</summary>
						<p>{answer}</p>
					</details>
				{:else}<div class="question">
						<div class="prompt">{question.trim() ? question : answer}</div>
					</div>{/if}
			{/each}
		{/if}
		{#if tools}{@render tools(-1)}{/if}
	</div>
{/if}

<style>
	.stories {
		container-type: inline-size;
		overflow-wrap: anywhere;
		--rule: color-mix(in srgb, currentColor 18%, transparent);
	}
	.question,
	details {
		border-bottom: 1px solid var(--rule);
		padding: 1.15rem 0;
	}
	.question:first-child,
	details:first-child {
		border-top: 1px solid var(--rule);
	}
	summary,
	.prompt,
	h3 {
		font-family: var(--theme-font-heading, inherit);
		font-weight: 620;
		font-size: clamp(1.15rem, 3cqw, 1.55rem);
		line-height: 1.3;
		letter-spacing: -0.02em;
		white-space: pre-wrap;
	}
	summary,
	.prompt {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.8rem;
	}
	summary,
	.toggle {
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	.label {
		min-width: 0;
		flex: 1;
	}
	.toggle,
	.cross {
		width: 2.2rem;
		height: 2.2rem;
		display: grid;
		place-items: center;
		flex: none;
	}
	.cross {
		position: relative;
		background: color-mix(in srgb, currentColor 6%, transparent);
		border-radius: 50%;
	}
	.cross::before,
	.cross::after {
		content: '';
		position: absolute;
		width: 0.95rem;
		height: 2px;
		background: currentColor;
		border-radius: 2px;
	}
	.cross::after {
		transform: rotate(90deg);
	}
	details[open] .cross::after,
	[aria-expanded='true'] .cross::after {
		transform: none;
	}
	@media (prefers-reduced-motion: no-preference) {
		.cross::after {
			transition: transform 0.18s ease;
		}
	}
	p {
		max-width: 70ch;
		opacity: 0.8;
		margin-top: 0.7rem;
		line-height: 1.6;
		white-space: pre-wrap;
	}
	ol {
		margin: 0;
		list-style: none;
		padding: 0;
	}
	li {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		padding-left: 2.75rem;
		gap: 0.4rem;
	}
	li:not(:last-child) {
		padding-bottom: clamp(1.75rem, 5cqw, 3rem);
	}
	li:not(:last-child)::before {
		content: '';
		position: absolute;
		top: 1.55rem;
		bottom: -0.2rem;
		left: 1rem;
		width: 1px;
		background: var(--rule);
	}
	.dot {
		position: absolute;
		left: 1rem;
		translate: -50% 0;
		top: 0.55rem;
		width: 0.7rem;
		height: 0.7rem;
		background: currentColor;
		box-shadow: 0 0 0 0.28rem color-mix(in srgb, currentColor 10%, transparent);
		border-radius: 50%;
	}
	[data-number='true'] .dot {
		display: grid;
		place-items: center;
		font-size: 0.8rem;
		font-weight: 650;
		top: 0.06rem;
		width: 1.75rem;
		height: 1.75rem;
		background: var(--accent-700);
		color: white;
		box-shadow: none;
	}
	[data-number='true']:not(:last-child)::before {
		top: 2.1rem;
		bottom: 0.22rem;
	}
	.date {
		font-size: 0.87rem;
		font-weight: 550;
		opacity: 0.74;
		line-height: 1.8rem;
		white-space: pre-wrap;
	}
	.entry {
		min-width: 0;
	}
	.links {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.7rem;
	}
	@container (width >= 34rem) {
		li:has(.date) {
			grid-template-columns: minmax(0, 1fr) minmax(0, 3fr);
			gap: 1.1rem;
		}
	}
</style>
