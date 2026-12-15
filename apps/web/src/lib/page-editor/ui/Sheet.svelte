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
	// A phone keyboard can shrink the visual viewport without changing dvh.
	// Let the browser handle pinch zoom instead of chasing its viewport.
	let sheet = $state<HTMLElement | null>(null);
	$effect(() => {
		const viewport = window.visualViewport;
		const el = sheet;
		if (!open || !phone.current || !viewport || !el) return;
		const fit = () => {
			const raised = viewport.scale === 1 && innerHeight - viewport.height > 80;
			const bottom = Math.max(0, innerHeight - viewport.height - viewport.offsetTop);
			el.style.bottom = raised ? `${bottom}px` : '';
			el.style.top = raised && full ? `${viewport.offsetTop}px` : '';
			el.style.maxHeight = raised ? `${viewport.height}px` : '';
			if (
				raised &&
				document.activeElement instanceof HTMLElement &&
				el.contains(document.activeElement)
			) {
				document.activeElement.scrollIntoView({ block: 'nearest', behavior: 'instant' });
			}
		};
		viewport.addEventListener('resize', fit);
		viewport.addEventListener('scroll', fit);
		fit();
		return () => {
			viewport.removeEventListener('resize', fit);
			viewport.removeEventListener('scroll', fit);
		};
	});
	// Keep the menu aligned with the dots, but don't flip the palette onto a
	// right-edge card when there's ample space beyond its other edge.
	let leftOffset = $state<number>();
	$effect(() => {
		leftOffset = undefined;
		if (!open || phone.current || side !== 'right' || !anchor?.hasAttribute('data-settings-button'))
			return;
		const trigger = anchor;
		const card = trigger.closest('[data-sticker-card]');
		if (!card) return;
		function place() {
			const dot = trigger.getBoundingClientRect();
			const edge = card!.getBoundingClientRect().left;
			const room = 20 * parseFloat(getComputedStyle(document.documentElement).fontSize) + 32;
			leftOffset = innerWidth - dot.right < room && edge >= room ? dot.left - edge + 16 : undefined;
		}
		const observer = new ResizeObserver(place);
		observer.observe(card);
		window.addEventListener('resize', place);
		place();
		return () => {
			observer.disconnect();
			window.removeEventListener('resize', place);
		};
	});
</script>

{#if phone.current}
	{@render button?.({ props: { onclick: () => (open = true) } })}
	<Modal
		bind:ref={sheet}
		bind:open
		{title}
		onOpenAutoFocus={(event) => event.preventDefault()}
		{onCloseAutoFocus}
		class={cn(
			'top-auto bottom-0 left-0 max-h-[72dvh] w-full max-w-none translate-x-0 translate-y-0 rounded-b-none border-x-0 border-b-0 p-5 pb-8 has-[[data-pin-preview]]:max-h-[94dvh] [&>header]:mb-3 [&>header_h2]:text-base',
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
		side={leftOffset === undefined ? side : 'left'}
		sideOffset={leftOffset ?? sideOffset ?? (side === 'top' ? 18 : 10)}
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
