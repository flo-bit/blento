<script lang="ts">
	import { onMount } from 'svelte';
	import { listCopies } from '#lib/home/iterations/edit-store.ts';

	let copies = $state.raw<Awaited<ReturnType<typeof listCopies>>>();
	let failed = $state(false);
	onMount(() => {
		listCopies().then(
			(found) => (copies = found),
			() => (failed = true)
		);
	});
</script>

<svelte:head><title>Homepage copies</title></svelte:head>
<main class="mx-auto grid max-w-md gap-4 p-6 text-sm">
	<h1 class="text-lg font-semibold">Homepage copies</h1>
	<p>Saved only in this browser.</p>
	{#if failed}
		<p role="alert">This browser’s storage couldn’t be read.</p>
	{:else if copies}
		<ul class="grid gap-2">
			{#each copies as { id, name, created } (id)}
				<li>
					<a class="underline" href="/home-preview/edit/{id}" data-sveltekit-reload>{name}</a>
					<time datetime={new Date(created).toISOString()}>
						{new Date(created).toLocaleString()}
					</time>
				</li>
			{:else}
				<li>None yet.</li>
			{/each}
		</ul>
	{/if}
	<a class="underline" href="/home-preview">Homepage preview</a>
</main>
