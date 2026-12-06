<script lang="ts">
	import { Toaster } from 'svelte-sonner';

	// One neutral toast; the colour class swaps the accent ramp for the icon and border.
	const base =
		'toast rounded-ui border-base-300 dark:border-base-800 bg-base-50 dark:bg-base-900 text-base-950 dark:text-base-50 mx-2 flex w-fit min-w-12 items-center gap-2 border p-3.5 text-sm shadow-lg sm:fixed sm:right-0 sm:bottom-4 sm:min-w-64 [&_[data-icon]]:text-accent-600 dark:[&_[data-icon]]:text-accent-400';
</script>

<Toaster
	position="bottom-right"
	toastOptions={{
		unstyled: true,
		classes: {
			toast: base,
			title: 'text-sm font-medium',
			description: 'text-base-600 dark:text-base-400 mt-0.5 text-xs',
			success: 'green',
			error: 'red',
			info: 'sky'
		}
	}}
/>
