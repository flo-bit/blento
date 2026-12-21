<script module lang="ts">
	import { getContext, setContext } from 'svelte';

	// Toolbar dialogs replace the editor's sheets. A keyboard activation has no
	// outside pointer event, and a pointer dismissal can arrive after the click.
	const sheets = Symbol('editor sheets');
	export function editorSheets() {
		const open = setContext(sheets, new Set<() => void>());
		return () => {
			for (const close of open) close();
		};
	}
</script>

<script lang="ts">
	// Settings next to the thing: a popover on wide screens, a sheet from the bottom on phones.
	// The page stays visible and live behind both.
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { prefersReducedMotion } from 'svelte/motion';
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
		side?: 'top' | 'right' | 'bottom' | 'left' | 'center';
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

	const active = getContext<Set<() => void> | undefined>(sheets);
	$effect(() => {
		if (!open || !active) return;
		const close = () => (open = false);
		active.add(close);
		return () => {
			active.delete(close);
		};
	});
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
	// A phone sheet covers the lower page. Keep the card it edits in view above it, adding
	// only the scroll room that takes. The page settles back when the sheet closes.
	$effect(() => {
		const el = sheet;
		if (!open || !phone.current || full || !el || !anchor) return;
		const subject =
			anchor.closest<HTMLElement>('[data-node]') ?? (anchor.closest('[data-section]') && anchor);
		if (!subject) return;
		const root = document.documentElement;
		const frame = requestAnimationFrame(() => {
			const top = (document.querySelector('header')?.getBoundingClientRect().bottom ?? 0) + 20;
			const bottom = el.getBoundingClientRect().top - 20;
			const box = subject.getBoundingClientRect();
			let by = 0;
			if (box.top < top || box.height > bottom - top) by = box.top - top;
			else if (box.bottom > bottom) by = box.bottom - bottom;
			if (!by) return;
			const room = root.scrollHeight - innerHeight - scrollY;
			if (by > room) root.style.paddingBottom = `${Math.ceil(by - room)}px`;
			window.scrollBy({ top: by, behavior: prefersReducedMotion.current ? 'instant' : 'smooth' });
		});
		return () => {
			cancelAnimationFrame(frame);
			root.style.paddingBottom = '';
		};
	});
	// A centered action can cover the entire card. Neither side necessarily has room.
	// Give Kit the panel's left edge as a virtual anchor. Kit still fits the height
	// and tracks the real trigger as the page or a media rail scrolls or resizes.
	let panel: HTMLElement | undefined;
	function measure(element: HTMLElement) {
		panel = element;
		return () => (panel = undefined);
	}
	function centered(trigger: HTMLElement) {
		const rail = trigger.closest('[data-layout].rail');
		return {
			contextElement: trigger,
			getBoundingClientRect() {
				const rect = trigger.getBoundingClientRect();
				const width = panel?.offsetWidth ?? 0;
				const track = rail?.getBoundingClientRect();
				let x = rect.left + (rect.width - width) / 2;
				if (track && track.width >= width)
					x = Math.max(track.left, Math.min(x, track.right - width));
				const viewport = window.visualViewport;
				const start = viewport?.offsetLeft ?? 0;
				const end = start + (viewport?.width ?? innerWidth);
				x = Math.max(start + 16, Math.min(x, end - width - 16));
				return new DOMRect(x, rect.top + rect.height / 2);
			}
		};
	}
	const center = $derived(side === 'center' && anchor ? centered(anchor) : null);
	const padding = $derived.by(() => {
		if (!center) return 12;
		const header = document.querySelector('.editor-header')?.getBoundingClientRect();
		return { top: (header?.bottom ?? 0) + 12, right: 12, bottom: 12, left: 12 };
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
		onOpenAutoFocus={(event) => {
			// Stay inside the modal without raising the phone keyboard.
			event.preventDefault();
			sheet?.focus({ preventScroll: true });
		}}
		{onCloseAutoFocus}
		class={cn(
			'top-auto bottom-0 left-0 max-h-[68dvh] w-full max-w-none translate-x-0 translate-y-0 rounded-b-none border-x-0 border-b-0 p-5 pb-8 has-[[data-pin-preview]]:max-h-[94dvh] sm:p-5 sm:pb-8 [&>header_h2]:text-base',
			// Close stays in reach while the sheet scrolls.
			'[&_:is(input,textarea,select)]:scroll-mt-16 [&>header]:sticky [&>header]:-top-5 [&>header]:z-10 [&>header]:-mx-5 [&>header]:-mt-5 [&>header]:mb-0 [&>header]:bg-inherit [&>header]:px-5 [&>header]:pt-5 [&>header]:pb-3',
			full && 'top-0 flex h-dvh max-h-none flex-col rounded-none border-0 pb-0 sm:pb-0',
			// A picker step brings its own Back, title and Close.
			'has-[[data-picker-header]]:[&>header]:hidden'
		)}
	>
		{@render children()}
	</Modal>
{:else}
	<!-- Kit may keep the closing portal mounted for an exit animation. -->
	<Popover
		bind:open
		inert={!open}
		{@attach center ? measure : undefined}
		customAnchor={button ? undefined : (center ?? anchor)}
		onInteractOutside={(event) => {
			if (toggleAnchor && anchor?.contains(event.target as Node)) event.preventDefault();
		}}
		side={side === 'center' ? 'right' : leftOffset === undefined ? side : 'left'}
		sideOffset={center ? 0 : (leftOffset ?? sideOffset ?? (side === 'top' ? 18 : 10))}
		align={center ? 'center' : align}
		sticky={center ? 'always' : 'partial'}
		strategy={center ? 'fixed' : 'absolute'}
		collisionPadding={padding}
		{onCloseAutoFocus}
		aria-label={title}
		data-editor-popover={center ? 'center' : 'anchor'}
		class={cn(
			'border-base-300 dark:border-base-600 dark:bg-base-800 max-h-[min(34rem,calc(100dvh-2rem),var(--bits-popover-content-available-height,100dvh))] w-80 overflow-y-auto rounded-2xl bg-white shadow-[0_3px_8px_#0001,0_14px_48px_#0002] dark:shadow-[0_14px_48px_#0007]',
			className
		)}
	>
		{#snippet trigger({ props })}{@render button?.({ props })}{/snippet}
		{@render children()}
	</Popover>
{/if}

<style>
	/* Bits positions the outer wrapper and reports the final side after collision handling. */
	@media (prefers-reduced-motion: no-preference) {
		:global([data-editor-popover='anchor']) {
			transform-origin: var(--bits-floating-transform-origin, center);
		}
		:global([data-editor-popover][data-state='open']) {
			animation: open-panel 140ms cubic-bezier(0.2, 0.75, 0.25, 1);
		}
	}
	@keyframes open-panel {
		from {
			opacity: 0;
			scale: 0.97;
		}
	}
</style>
