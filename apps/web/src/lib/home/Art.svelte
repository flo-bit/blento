<script lang="ts">
	// A Transhumans drawing (transhumans.xyz, CC0) on a disc of the accent, as on atmo.blog: the
	// drawing is black and white, so it reads the same in light and dark mode.
	let { src, class: className = '' }: { src: string; class?: string } = $props();
</script>

<div
	class={[
		'before:bg-accent-200 dark:before:bg-accent-400 relative before:absolute before:inset-[9%] before:rounded-full',
		className
	]}
>
	<img {src} alt="" width="1080" height="1080" class="relative w-full" />
</div>
