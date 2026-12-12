<script lang="ts">
	// Settings next to the thing: a popover on wide screens, a sheet from the bottom on phones.
	// The page stays visible and live behind both.
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { Modal, Popover, cn } from '@atmo-dev/kit';

	let {
		open = $bindable(false),
		title,
		anchor = null,
		toggleAnchor = false,
		side = 'bottom',
		sideOffset,
		align = 'center',
		button,
		class: className,
		full = false,
		onCloseAutoFocus,
		children
	}: {
		open?: boolean;
		title: string;
		/** The element the popover points at when there is no button. */
		anchor?: HTMLElement | null;
		toggleAnchor?: boolean;
		side?: 'top' | 'right' | 'bottom' | 'left';
		sideOffset?: number;
		align?: 'start' | 'center' | 'end';
		button?: Snippet<[{ props: Record<string, unknown> }]>;
		class?: string;
		/** On phones, the whole screen instead of a sheet from the bottom. */
		full?: boolean;
		/** Where the focus goes when it closes; prevent the default to place it yourself. */
		onCloseAutoFocus?: (event: Event) => void;
		children: Snippet;
	} = $props();

	const phone = new MediaQuery('(width < 48rem)', false);
</script>

{#if phone.current}
	{@render button?.({ props: { onclick: () => (open = true) } })}
	<Modal
		bind:open
		{title}
		onOpenAutoFocus={(event) => event.preventDefault()}
		{onCloseAutoFocus}
		class={cn(
			'top-auto bottom-0 left-0 max-h-[72dvh] w-full max-w-none translate-x-0 translate-y-0 rounded-b-none border-x-0 border-b-0 p-5 pb-8 [&>header]:mb-3 [&>header_h2]:text-base',
			full && 'top-0 flex h-dvh max-h-none flex-col rounded-none border-0 pb-0'
		)}
	>
		{@render children()}
	</Modal>
{:else}
	<Popover
		bind:open
		customAnchor={button ? undefined : anchor}
		onInteractOutside={(event) => {
			if (toggleAnchor && anchor?.contains(event.target as Node)) event.preventDefault();
		}}
		{side}
		sideOffset={sideOffset ?? (side === 'top' ? 18 : 10)}
		{align}
		collisionPadding={12}
		{onCloseAutoFocus}
		aria-label={title}
		class={cn(
			'border-base-300 dark:border-base-600 dark:bg-base-800 max-h-[min(34rem,calc(100dvh-2rem),var(--bits-popover-content-available-height,100dvh))] w-80 overflow-y-auto rounded-2xl bg-white shadow-[0_3px_8px_#0001,0_14px_48px_#0002] dark:shadow-[0_14px_48px_#0007]',
			className
		)}
	>
		{#snippet trigger({ props })}{@render button?.({ props })}{/snippet}
		{@render children()}
	</Popover>
{/if}
