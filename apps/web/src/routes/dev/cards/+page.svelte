<!-- `import.meta.env.DEV` is replaced at build time: a production build drops the playground,
     its examples and its controls. The server load answers 404 there. -->
{#if import.meta.env.DEV}
	{#await import('#lib/dev/cards/Playground.svelte') then { default: Playground }}
		<Playground />
	{/await}
{/if}
