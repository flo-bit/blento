<script lang="ts">
	// The header of a choice inside the Content picker: Back, the service and Close in one row.
	// It replaces the sheet's own title (see the Add sheet's class in PageEditor).
	import type { Snippet } from 'svelte';
	import { Button, Icon } from '@atmo-dev/kit';
	import { ChevronLeft, X, type IconNode } from '@sketchyicons/svelte';
	import type { TileLogo } from '../tile-logos.ts';
	import TileMark from './TileMark.svelte';
	let {
		title,
		icon,
		logo,
		backId,
		onback,
		onclose,
		children
	}: {
		title: string;
		icon: IconNode;
		logo?: TileLogo;
		backId: string;
		onback: () => void;
		onclose: () => void;
		/** Destination beside the title, wrapping when space is tight. */
		children?: Snippet;
	} = $props();
</script>

<div data-picker-header class="-mx-2 mb-2 flex min-w-0 shrink-0 items-center gap-1">
	<Button
		id={backId}
		size="sm"
		variant="ghost"
		class="size-11 shrink-0 p-0"
		aria-label="Back"
		onclick={onback}
	>
		<Icon img={ChevronLeft} size={18} />
	</Button>
	<span class="grid size-6 shrink-0 place-items-center" aria-hidden="true">
		<TileMark {icon} {logo} size={20} />
	</span>
	<div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5">
		<h3 class="truncate leading-tight font-medium" {title}>{title}</h3>
		{@render children?.()}
	</div>
	<Button
		size="sm"
		variant="ghost"
		class="size-11 shrink-0 p-0"
		aria-label="Close"
		onclick={onclose}
	>
		<Icon img={X} size={18} />
	</Button>
</div>
