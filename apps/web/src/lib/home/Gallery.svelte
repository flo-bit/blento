<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Icon, Modal } from '@atmo-dev/kit';
	import { ArrowLeft, ArrowRight, Maximize2 } from '@sketchyicons/svelte';

	// Cropped desktop and phone previews of original sites built with the editor.
	// The small desktop covers keep the full pages off the initial load path.
	const examples = [
		{
			id: 'kitchen',
			name: 'Nell’s kitchen',
			kind: 'Personal homepage',
			alt: 'A sketch of a reader hugging a cup above kitchen notes and links to friends.'
		},
		{
			id: 'orbit',
			name: 'Two Orbits',
			kind: 'Album release',
			alt: 'Lio Static’s pink and violet album artwork, listening links and upcoming shows.'
		},
		{
			id: 'tide',
			name: 'Salt air',
			kind: 'Photography portfolio',
			alt: 'A dark gallery of coastal photographs with captions, a field note and a contact link.'
		},
		{
			id: 'mina',
			name: 'Mina Mori',
			kind: 'Classic Blento grid',
			alt: 'A personal grid with photos from Japan, a Shiba named Mochi, a photo diary and social links.'
		},
		{
			id: 'pear',
			name: 'Pulp',
			kind: 'Independent magazine',
			alt: 'A magazine cover with a photograph of a pear, a table of contents and a link to order the issue.'
		},
		{
			id: 'port',
			name: 'Post from Procida',
			kind: 'Travel journal',
			alt: 'A journal from the Bay of Naples with photographs and notes from the harbour.'
		},
		{
			id: 'modem',
			name: 'Kitty Dial-Up',
			kind: 'Personal homepage',
			alt: 'A black cat with green eyes, a wall of website buttons, personal updates and a webring.'
		},
		{
			id: 'court',
			name: 'North Wall',
			kind: 'Architecture archive',
			alt: 'An architectural photo essay about light and shadow on concrete buildings.'
		}
	];
	const first = examples.findIndex(({ id }) => id === 'mina');
	let current = $state(first);
	let preview = $state<(typeof examples)[number]>();
	let open = $state(false);
	let rail: HTMLDivElement;
	let drag = $state<{ x: number; scroll: number; pointer: number }>();
	let moved = false;
	const arrow = 'size-11 rounded-full border-zinc-300 dark:border-zinc-700';

	function stride() {
		return (rail.scrollWidth - rail.clientWidth) / (examples.length - 1);
	}
	function go(index: number) {
		rail.scrollTo({
			left: stride() * index,
			behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
		});
	}
	let lastStep = 0;
	function sync() {
		const step = stride();
		if (!step) return;
		// WebKit can keep the old pixel offset on resize. Keep the same page instead.
		if (step !== lastStep) {
			lastStep = step;
			rail.scrollLeft = current * step;
		} else {
			current = Math.max(0, Math.min(examples.length - 1, Math.round(rail.scrollLeft / step)));
		}
	}
	onMount(() => {
		rail.dataset.ready = '';
		sync();
		const observer = new ResizeObserver(sync);
		observer.observe(rail);
		return () => observer.disconnect();
	});
	function wheel(e: WheelEvent) {
		// Some mice still send a vertical delta with Shift. Leave normal scrolling native.
		if (!e.shiftKey || e.ctrlKey || e.deltaX || !e.deltaY) return;
		const target = current + Math.sign(e.deltaY);
		if (target < 0 || target >= examples.length) return;
		e.preventDefault();
		go(target);
	}
	function down(e: PointerEvent) {
		moved = false;
		if (e.pointerType === 'mouse' && e.button === 0) {
			drag = { x: e.clientX, scroll: rail.scrollLeft, pointer: e.pointerId };
		}
	}
	function move(e: PointerEvent) {
		if (!drag || drag.pointer !== e.pointerId) return;
		const dx = e.clientX - drag.x;
		if (!moved && Math.abs(dx) < 4) return;
		moved = true;
		rail.setPointerCapture(e.pointerId);
		rail.scrollLeft = drag.scroll - dx;
	}
	function release(e: PointerEvent) {
		if (!drag || drag.pointer !== e.pointerId) return;
		const delta = drag.x - e.clientX;
		const step = stride();
		const from = Math.round(drag.scroll / step);
		drag = undefined;
		if (moved) {
			const nearest = Math.round(rail.scrollLeft / step);
			go(nearest === from && Math.abs(delta) > step * 0.16 ? from + Math.sign(delta) : nearest);
		}
	}
	function show(index: number) {
		preview = examples[index];
		open = true;
	}
</script>

<section aria-label="Example websites">
	<div
		class="rail"
		role="group"
		aria-label="Website previews"
		bind:this={rail}
		style:--first={first}
		class:dragging={drag}
		onscroll={sync}
		onwheel={wheel}
		onpointerdown={down}
		onpointermove={move}
		onpointerup={release}
		onpointercancel={release}
		onlostpointercapture={release}
	>
		{#each examples as site, i (site.id)}
			<button
				class="page"
				type="button"
				tabindex="-1"
				aria-label="Preview {site.name}"
				onclick={(e) => {
					if (!moved || !e.detail) show(i);
				}}
			>
				<picture>
					<source media="(max-width: 600px)" srcset="/home/sites/{site.id}-390.webp" />
					<img
						alt=""
						draggable="false"
						src="/home/sites/{site.id}.webp"
						width="800"
						height="650"
						fetchpriority={i === first ? 'high' : 'low'}
						loading={Math.abs(i - first) < 2 ? 'eager' : 'lazy'}
					/>
				</picture>
			</button>
		{/each}
	</div>
	<div class="browse">
		<Button
			size="icon"
			variant="secondary"
			class={arrow}
			aria-label="Previous website"
			disabled={!current}
			onclick={() => go(current - 1)}
		>
			<Icon img={ArrowLeft} size={19} />
		</Button>
		<button
			type="button"
			class="caption"
			onclick={() => show(current)}
			aria-label="View full page: {examples[current].name}"
		>
			<span aria-live="polite">
				<b>{examples[current].name} <Icon img={Maximize2} size={14} /></b>{examples[current].kind}
			</span>
		</button>
		<Button
			size="icon"
			variant="secondary"
			class={arrow}
			aria-label="Next website"
			disabled={current === examples.length - 1}
			onclick={() => go(current + 1)}
		>
			<Icon img={ArrowRight} size={19} />
		</Button>
	</div>
</section>

<Modal
	bind:open
	title={preview?.name ?? 'Website preview'}
	class="max-w-5xl rounded-2xl p-0 sm:p-0 [&_h2]:text-base [&>header]:sticky [&>header]:top-0 [&>header]:m-0 [&>header]:items-center [&>header]:bg-inherit [&>header]:px-5 [&>header]:py-3"
>
	{#if preview}
		<picture>
			<source media="(max-width: 600px)" srcset="/home/sites/{preview.id}-390.webp" />
			<img src="/home/sites/{preview.id}-1360.webp" alt={preview.alt} class="w-full" />
		</picture>
	{/if}
</Modal>

<style>
	.rail {
		--size: min(43vw, clamp(28rem, 61svh, 36rem));
		--gap: clamp(14px, 2vw, 32px);
		display: flex;
		gap: var(--gap);
		padding: clamp(2rem, 3.2vw, 4rem) calc((100% - var(--size)) / 2) 1.65rem;
		overflow-x: auto;
		scrollbar-width: none;
		scroll-snap-type: x mandatory;
		overscroll-behavior-x: contain;
		user-select: none;
		cursor: grab;
	}
	.rail::-webkit-scrollbar {
		display: none;
	}
	.rail:not([data-ready]),
	.rail.dragging {
		scroll-snap-type: none;
	}
	.rail:not([data-ready]) .page {
		translate: calc(-1 * var(--first) * (var(--size) + var(--gap)));
	}
	.page {
		flex: 0 0 var(--size);
		position: relative;
		aspect-ratio: 1.32;
		scroll-snap-align: center;
		overflow: hidden;
		cursor: zoom-in;
		border-radius: clamp(10px, 1.1vw, 18px);
		background: var(--paper);
		box-shadow:
			0 0 0 1px #11112a14,
			0 2px 6px #0001,
			0 14px 28px -12px #11112a29;
	}
	.rail.dragging,
	.rail.dragging .page {
		cursor: grabbing;
	}
	.page img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: top;
		pointer-events: none;
	}
	.browse,
	.caption b {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
	}
	.caption {
		min-width: min(13rem, 58vw);
		cursor: zoom-in;
		letter-spacing: -0.02em;
		font-size: 0.875rem;
		color: var(--dim);
	}
	.caption b {
		font-size: 1rem;
		letter-spacing: -0.035em;
		font-weight: 610;
		color: var(--color-zinc-950);
	}
	:global(.dark) .caption b {
		color: white;
	}
	.caption:hover b {
		color: var(--ink);
	}
	@media (max-width: 900px) {
		.rail {
			--size: 64vw;
		}
	}
	@media (max-width: 600px) {
		.rail {
			--size: min(74vw, 22rem);
			padding-block: 2rem 1.4rem;
		}
		.page {
			aspect-ratio: 0.67;
		}
	}
</style>
