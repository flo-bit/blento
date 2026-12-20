<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { ArrowUpRight } from '@sketchyicons/svelte';
	let { class: className = '', layoutHref }: { class?: string; layoutHref?: string } = $props();
</script>

<div class={['text-xs font-light', className]}>
	{#if layoutHref}
		<a
			href={layoutHref}
			class="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-current/20 px-4 text-sm font-medium hover:bg-current/5 focus-visible:outline-offset-4"
		>
			Build a page like this <Icon img={ArrowUpRight} size={16} />
		</a>
	{:else}
		<div>
			made with <a
				href="https://atmo.page"
				target="_blank"
				class="hover:text-accent-600 dark:hover:text-accent-400 font-medium transition-colors duration-200"
			>
				atmo.page
			</a>
		</div>
	{/if}
	<div class="mt-1">
		<a
			href="/imprint"
			class="hover:text-accent-600 dark:hover:text-accent-400 transition-colors duration-200"
		>
			Imprint
		</a>
		<span class="mx-1 opacity-50">&middot;</span>
		<a
			href="/privacy"
			class="hover:text-accent-600 dark:hover:text-accent-400 transition-colors duration-200"
		>
			Privacy
		</a>
	</div>
</div>
