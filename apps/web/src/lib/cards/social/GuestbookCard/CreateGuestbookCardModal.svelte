<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import Input from '#lib/components/ui/Input.svelte';
	import Alert from '#lib/components/ui/Alert.svelte';
	import Textarea from '#lib/components/ui/Textarea.svelte';
	import { tick, untrack } from 'svelte';
	import { getDidContext } from '#lib/website/data/context.ts';
	import Modal from '#lib/components/modal/Modal.svelte';
	import type { CreationModalComponentProps } from '../../types';
	import { createPost } from '#lib/atproto/methods.ts';
	import { user } from '#lib/atproto/auth.svelte.ts';
	import { postLink } from '#lib/page-blocks/community/model.ts';

	let { item = $bindable(), oncreate, oncancel }: CreationModalComponentProps = $props();

	const owner = getDidContext();
	const canPost = $derived(!!owner && owner !== 'did:example:atmo-guest' && user.did === owner);
	let mode = $state<'create' | 'existing'>(
		untrack(() => (canPost && !item.cardData.href ? 'create' : 'existing'))
	);
	const creating = $derived(canPost && mode === 'create');
	let postField = $state<HTMLTextAreaElement | null>(null);
	let urlField = $state<HTMLInputElement | null>(null);

	// Each mode has one field: put the cursor in it.
	async function setMode(next: 'create' | 'existing') {
		mode = next;
		errorMessage = '';
		await tick();
		(next === 'create' ? postField : urlField)?.focus();
	}

	const profileUrl = `https://atmo.page/p/${owner}`;
	let postText = $state(`Reply to sign my guestbook! ${profileUrl}`);
	let postUrl = $state<string>(untrack(() => item.cardData.href ?? ''));
	let isPosting = $state(false);
	let errorMessage = $state('');

	function buildFacets(text: string, url: string) {
		const encoder = new TextEncoder();
		const encoded = encoder.encode(text);
		const urlBytes = encoder.encode(url);

		let byteStart = -1;
		for (let i = 0; i <= encoded.length - urlBytes.length; i++) {
			let match = true;
			for (let j = 0; j < urlBytes.length; j++) {
				if (encoded[i + j] !== urlBytes[j]) {
					match = false;
					break;
				}
			}
			if (match) {
				byteStart = i;
				break;
			}
		}

		if (byteStart === -1) return undefined;

		return [
			{
				index: { byteStart, byteEnd: byteStart + urlBytes.length },
				features: [{ $type: 'app.bsky.richtext.facet#link', uri: url }]
			}
		];
	}

	async function handleCreateNew() {
		if (!canPost || isPosting) return;
		if (!postText.trim()) {
			errorMessage = 'Post text cannot be empty.';
			return;
		}

		isPosting = true;
		errorMessage = '';

		try {
			const facets = buildFacets(postText, profileUrl);
			const response = await createPost({ expectedDid: owner, text: postText, facets });

			item.cardData.uri = response.uri;

			const rkey = response.uri.split('/').pop();
			item.cardData.href = `https://bsky.app/profile/${owner}/post/${rkey}`;

			oncreate();
		} catch (err) {
			errorMessage =
				err instanceof Error ? err.message : 'Failed to create post. Please try again.';
		} finally {
			isPosting = false;
		}
	}

	function handleExisting() {
		errorMessage = '';
		const parsed = postLink(postUrl);

		if (!parsed) {
			errorMessage = 'Paste a Bluesky post URL, not a profile.';
			return;
		}

		item.cardData.uri = parsed.uri;
		item.cardData.href = parsed.href;

		oncreate();
	}

	async function handleSubmit() {
		if (creating) {
			await handleCreateNew();
		} else {
			handleExisting();
		}
	}
</script>

<Modal title="Guestbook" onclose={oncancel}>
	<form
		onsubmit={(e) => {
			e.preventDefault();
			handleSubmit();
		}}
		class="flex flex-col gap-2"
	>
		{#if canPost}
			<div class="flex gap-2">
				<Button
					size="sm"
					variant="ghost"
					class={mode === 'create' ? 'bg-base-200 dark:bg-base-700' : ''}
					onclick={() => setMode('create')}
				>
					Create new post
				</Button>
				<Button
					size="sm"
					variant="ghost"
					class={mode === 'existing' ? 'bg-base-200 dark:bg-base-700' : ''}
					onclick={() => setMode('existing')}
				>
					Use existing post
				</Button>
			</div>
		{/if}

		{#if creating}
			<p class="text-base-500 dark:text-base-400 text-sm">
				This will create a post on your Bluesky account. Replies to that post will appear on your
				guestbook card.
			</p>
			<Textarea
				data-autofocus
				bind:value={postText}
				bind:ref={postField}
				aria-label="Post text"
				rows={4}
				class="mt-2"
			/>
		{:else}
			<p class="text-base-500 dark:text-base-400 text-sm">
				Paste a Bluesky post URL to show its replies here.
				{#if !canPost}Sign in to create a new post.{/if}
			</p>
			<Input
				data-autofocus
				bind:value={postUrl}
				bind:ref={urlField}
				aria-label="Bluesky post URL"
				placeholder="https://bsky.app/profile/handle/post/..."
			/>
		{/if}

		{#if errorMessage}
			<Alert type="error" title="Error"><span>{errorMessage}</span></Alert>
		{/if}

		<div class="mt-4 flex justify-end gap-2">
			<Button onclick={oncancel} variant="ghost">Cancel</Button>
			{#if creating}
				<Button type="submit" disabled={isPosting || !postText.trim()}>
					{isPosting ? 'Posting...' : 'Post to Bluesky & Create'}
				</Button>
			{:else}
				<Button type="submit" disabled={!postUrl.trim()}>
					{item.id === 'new' ? 'Create' : 'Save'}
				</Button>
			{/if}
		</div>
	</form>
</Modal>
