<script lang="ts">
	import { Button, Input } from '@atmo-dev/kit';
	import { coreCardType, newCardNode, tasksOf, everyId } from '@atmo-dev/kit/page-editor/core';
	import type { EditorProps } from '../types.ts';
	import { postLink, string } from './model.ts';
	let { ed, section, leaves, options }: EditorProps = $props();
	let value = $state(''),
		error = $state('');
	const nodes = $derived(section.children ?? []);
	let input = $state<HTMLInputElement | null>(null);
	export function addContent() {
		if (nodes.length) ed.say('Remove the current post to choose another.');
		else input?.focus();
	}
	function add(e: SubmitEvent) {
		e.preventDefault();
		const post = postLink(value),
			type = coreCardType('guestbook');
		if (!post || !type) {
			error = 'Paste a Bluesky post URL, not a profile.';
			return;
		}
		const made = newCardNode(type, post, {
			id: `book-${crypto.randomUUID()}`,
			page: ed.page.key ?? ed.open,
			did: ed.did
		});
		if ('error' in made) {
			error = made.error;
			return;
		}
		if (
			ed.replaceBlock({ ...section, children: [...nodes, made.node] }, [
				...tasksOf(ed.doc, ed.page, everyId([section])),
				...made.tasks
			])
		) {
			value = '';
			error = '';
		} else error = 'Could not add that post.';
	}
</script>

<div data-community="guestbook" class="grid gap-3">
	{#each nodes as node (node.id)}
		{@const data = leaves.get(node.id)?.item.cardData}
		<div
			data-node={node.id}
			class="flex flex-wrap items-center gap-2 p-4"
			class:postal={options.layout === 'postcards'}
			class:note={options.layout !== 'postcards' && options.layout !== 'classic'}
		>
			<div class="min-w-0 flex-1">
				<strong>Guestbook</strong>
				<p class="text-sm wrap-anywhere opacity-75">{string(data?.href) || string(data?.uri)}</p>
			</div>
			<Button size="sm" variant="ghost" onclick={() => ed.remove(node.id)}>Remove</Button>
		</div>
	{:else}
		<form class="mx-auto grid w-full max-w-lg gap-2" onsubmit={add}>
			<label class="grid gap-2 text-sm font-medium">
				Show replies to an existing Bluesky post
				<Input
					aria-label="Bluesky post URL"
					bind:ref={input}
					maxlength={1500}
					placeholder="https://bsky.app/profile/…/post/…"
					bind:value
				/>
			</label>
			{#if error}<p role="alert" class="text-sm">{error}</p>{/if}
			<Button type="submit" size="sm" class="justify-self-start">Use post</Button>
		</form>
	{/each}
</div>

<style>
	.postal {
		border: 4px solid;
		border-image: repeating-linear-gradient(
				45deg,
				#cd4760 0 9px,
				transparent 9px 18px,
				#5376bb 18px 27px,
				transparent 27px 36px
			)
			5;
	}
	.note {
		background: #ffcb4b33;
		position: relative;
	}
	.note::before {
		content: '';
		position: absolute;
		top: -0.45rem;
		left: 40%;
		width: 20%;
		height: 1rem;
		background: #d3b79599;
		transform: rotate(-3deg);
	}
</style>
