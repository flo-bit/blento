<script lang="ts">
	import { StickerPicker } from '@atmo-dev/kit/stickers';
	import { getLibrary } from './picker.ts';
	import { pin, type Pin, type Provider } from './records.ts';
	import { Button, Icon } from '@atmo-dev/kit';
	import { ChevronDown } from '@sketchyicons/svelte';
	import { chooseDrawing, chooseStarter, localPrefix, starters } from './starters.ts';
	import { drawMark, marks } from './marks.ts';

	let {
		onselect,
		onupload,
		onlift,
		onfile
	}: {
		onselect: (pin: Pin) => void;
		onupload: () => void;
		onlift?: (
			event: PointerEvent,
			image: HTMLImageElement,
			resolve: (accept: (source: File | Pin) => void) => void
		) => void;
		onfile: (file: File) => void;
	} = $props();
	// Keep Kit responsible for the selection (including duplicate thumbnails and
	// paginated results). A drag activates the same button but defers insertion.
	let press:
		{ event: PointerEvent; image: HTMLImageElement; button: HTMLButtonElement } | undefined;
	let lift: PointerEvent | undefined;
	function down(e: PointerEvent) {
		if (!onlift || !e.isPrimary || e.button !== 0) return;
		const button = (e.target as Element).closest('button');
		const image = button?.querySelector('img');
		if (!button || !image) return;
		button.setPointerCapture(e.pointerId);
		press = { event: e, image, button };
	}
	function move(e: PointerEvent) {
		if (
			!press ||
			press.event.pointerId !== e.pointerId ||
			!press.button.hasPointerCapture(e.pointerId)
		)
			return;
		const dx = e.clientX - press.event.clientX,
			dy = e.clientY - press.event.clientY;
		if (
			Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 10 : 5) ||
			(e.pointerType === 'touch' && Math.abs(dx) < Math.abs(dy))
		)
			return;
		lift = e;
		press.button.click();
		lift = press = undefined;
	}
	// File choices sit beside Kit, not in Saved or Created: no invented record identity.
	let expanded = $state(false);
	let filter = $state('');
	const artwork = marks.map((mark) => ({
		...mark,
		src: typeof document === 'undefined' ? undefined : drawMark(mark, 144).toDataURL()
	}));
	const visible = $derived(
		filter
			? artwork.filter((item) =>
					`${item.name} ${item.tags} paper ink`.toLowerCase().includes(filter)
				)
			: expanded
				? artwork
				: artwork.slice(0, 4)
	);
	function choose(mark: (typeof marks)[number]) {
		const file = (accept: (file: File) => void) =>
			chooseDrawing(drawMark(mark, 512), mark.name, accept);
		if (lift && press && onlift) onlift(lift, press.image, file);
		else file(onfile);
	}
	const library = getLibrary()();
	const provider: Provider = async (request) => {
		const { query, cursor, signal, source } = request;
		if (source !== 'explore') return library ? library(request) : { items: [] };
		const local = cursor ? [] : starters(query);
		const params = new URLSearchParams({ q: query.slice(0, 160), start: cursor ?? '0' });
		try {
			const response = await fetch(`/api/stickers?${params}`, {
				signal,
				credentials: 'omit',
				redirect: 'error'
			});
			if (!response.ok) throw new Error('Explore unavailable');
			const page: Awaited<ReturnType<Provider>> = await response.json();
			return { items: [...page.items, ...local], cursor: page.cursor };
		} catch (error) {
			if (!local.length || signal.aborted) throw error;
			return { items: local };
		}
	};
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class:draggable={!!onlift}
	class="picker"
	oninput={(e) => {
		if (e.target instanceof HTMLInputElement && e.target.type === 'search')
			filter = e.target.value.trim().toLowerCase();
	}}
	onpointerdown={down}
	onpointermove={move}
	onpointerup={() => (press = undefined)}
	onpointercancel={() => (press = undefined)}
	ondragstart={(event) => {
		if (onlift) event.preventDefault();
	}}
>
	{#snippet paper()}
		<div class="mt-2" role="group" aria-label="Paper and ink">
			{#if !filter}
				<Button
					size="sm"
					variant="ghost"
					class="mb-1 w-full justify-between px-1"
					aria-expanded={expanded}
					onclick={() => (expanded = !expanded)}
				>
					Paper & ink <Icon img={ChevronDown} size={15} class={expanded ? 'rotate-180' : ''} />
				</Button>
			{/if}
			<div class="paper grid grid-cols-4 gap-1 rounded-xl p-1">
				{#each visible as mark (mark.name)}
					<Button
						variant="ghost"
						class="h-auto! min-h-11 w-full min-w-0 p-1! focus-visible:-outline-offset-2"
						title={mark.name}
						aria-label={mark.name}
						onclick={() => choose(mark)}
					>
						<img
							alt={mark.name}
							src={mark.src}
							class="aspect-square max-h-14 w-full object-contain"
							draggable="false"
						/>
					</Button>
				{/each}
			</div>
		</div>
	{/snippet}
	<StickerPicker
		{provider}
		sources={library ? ['explore', 'saved', 'created'] : ['explore']}
		{onupload}
		onselect={(selection) => {
			const local = selection.uri.startsWith(localPrefix);
			const ref = local ? undefined : pin(selection);
			if (lift && press && onlift) {
				onlift(lift, press.image, (accept) => {
					if (local) chooseStarter(selection.uri, accept);
					else if (ref) accept(ref);
				});
			} else if (local) chooseStarter(selection.uri, onfile);
			else if (ref) onselect(ref);
		}}
	/>
	{#if visible.length}{@render paper()}{/if}
</div>

<style>
	.paper {
		background:
			radial-gradient(circle, #80602d33 0.7px, transparent 0.9px) center / 10px 10px,
			#fff8e9;
	}
	@media (prefers-reduced-motion: no-preference) {
		.paper img {
			transition: transform 140ms ease-out;
		}
		.paper :global(button:is(:hover, :focus-visible) img) {
			transform: rotate(-5deg) scale(1.09);
		}
	}
	/* Reserve the loaded size from the first paint. Only Kit's results scroll,
	   taking back the space from Paper & ink when a search hides it. */
	.picker {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		height: min(33rem, calc(48dvh + 11rem));
	}
	/* Leave room for the page's recovery strip below the picker. */
	.draggable {
		height: clamp(20rem, calc(72dvh - 10.25rem), 26.75rem);
	}
	.picker :global([data-slot='sticker-picker'] > .overflow-y-auto) {
		flex: 1;
		max-height: none;
	}
	.draggable :global(button:has(img)) {
		cursor: grab;
		touch-action: pan-y;
		user-select: none;
	}
	.draggable :global(img) {
		-webkit-user-drag: none;
	}
</style>
