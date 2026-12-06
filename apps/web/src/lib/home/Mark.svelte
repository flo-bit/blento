<script lang="ts">
	let { class: className = '' }: { class?: string } = $props();
</script>

<svg viewBox="0 0 180 180" class={className} aria-hidden="true">
	<rect width="100" height="100" rx="26" class="fill-accent-400" />
	<rect x="115" width="65" height="100" rx="22" class="fill-base-300 dark:fill-base-700" />
	<rect y="115" width="180" height="65" rx="22" class="fill-base-900 dark:fill-base-100" />
</svg>
