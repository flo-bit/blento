<script lang="ts">
	import { BRAND } from '#lib/brand.ts';
	import Claim from './Claim.svelte';
	import Kinds from './Kinds.svelte';
	import Start from './Start.svelte';

	// The colour picked under the examples is the accent of the whole page.
	let accent = $state('pink');
</script>

<main class="{accent} mx-auto w-full max-w-6xl flex-1 px-5 pt-16 sm:px-10 sm:pt-20">
	<p class="font-semibold tracking-tight">{BRAND.name}</p>
	<h1
		class="mt-6 text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:mt-8 sm:text-6xl"
	>
		Make a page. Or a whole site.
	</h1>
	<p class="text-base-600 dark:text-base-400 mt-5 max-w-xl text-lg leading-relaxed text-pretty">
		Four ways to start. Free, and saved in your own Bluesky account, not ours.
	</p>

	<Kinds bind:accent />

	<section class="py-20 sm:py-28">
		{#if BRAND.subdomains}
			<Claim />
		{:else}
			<Start />
		{/if}
		<p class="text-base-600 dark:text-base-400 mt-12 max-w-xl leading-relaxed text-pretty">
			Your site is stored in your account in an open format. You can take it with you, other apps
			can read it, and it can live on your own domain.
		</p>
	</section>
</main>
