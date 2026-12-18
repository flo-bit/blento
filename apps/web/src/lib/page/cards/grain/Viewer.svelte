<script lang="ts">
	import { PhotoLightbox, type Photo } from '@atmo-dev/kit';
	import { safeSrc, cellStyle } from '../../safe.ts';

	// Kit's lightbox over an ordered set of photos: arrows, swipes and keys move through them in
	// order, a tap or the 2x control zooms, and ALT shows a photo's description.
	let { photos, label }: { photos: Photo[]; label: string } = $props();
	let open = $state(false);
	let index = $state(0);
	let trigger = $state<HTMLElement>();
	let zoom = $state(false);
	let alt = $state(false);
	let point = $state({ x: 50, y: 50 });
	// Another slide starts unzoomed, also after a swipe.
	$effect(() => {
		if (!open || !photos[index]) return;
		zoom = false;
		alt = false;
		point = { x: 50, y: 50 };
	});

	export function show(at: number, from: HTMLElement) {
		trigger = from;
		index = at;
		open = true;
	}

	function aim(event: PointerEvent & { currentTarget: HTMLButtonElement }) {
		if (!zoom) return;
		const rect = event.currentTarget.getBoundingClientRect();
		point = {
			x: (100 * (event.clientX - rect.left)) / rect.width,
			y: (100 * (event.clientY - rect.top)) / rect.height
		};
	}
</script>

<PhotoLightbox {photos} {label} bind:open bind:index returnFocus={trigger}>
	{#snippet photo({ photo: frame, index: i, current })}
		<button
			type="button"
			data-lightbox-photo
			tabindex={current ? 0 : -1}
			class={['print', zoom && current && 'zoomed']}
			style:--ratio={frame.width && frame.height ? frame.width / frame.height : 1}
			aria-label={`${zoom ? 'Zoom out' : 'Zoom in'}: ${frame.alt || `Photo ${i + 1}`}`}
			onpointerdown={(event) => {
				if (zoom) {
					event.stopPropagation();
					event.currentTarget.setPointerCapture(event.pointerId);
				}
			}}
			onpointermove={aim}
			onclick={(event) => {
				if (!event.defaultPrevented) zoom = !zoom;
			}}
		>
			<span style={cellStyle({ '--px': `${point.x}%`, '--py': `${point.y}%` })}>
				<img src={safeSrc(frame.src)} alt={frame.alt ?? ''} draggable="false" />
			</span>
		</button>
	{/snippet}
	{#snippet actions({ photo: frame })}
		{#if alt && frame.alt}<p class="caption" aria-live="polite">{frame.alt}</p>{/if}
		{#if frame.alt}
			<button
				type="button"
				class="tool"
				aria-label="Show description"
				aria-pressed={alt}
				onclick={() => (alt = !alt)}
			>
				ALT
			</button>
		{/if}
		<button
			type="button"
			class="tool"
			aria-label="Double size"
			aria-pressed={zoom}
			onclick={() => (zoom = !zoom)}
		>
			2×
		</button>
	{/snippet}
</PhotoLightbox>

<style>
	.print {
		width: min(94vw, calc((100dvh - 9rem) * var(--ratio)));
		aspect-ratio: var(--ratio);
		overflow: hidden;
		cursor: zoom-in;
	}
	.print span {
		transform-origin: var(--px) var(--py);
		display: block;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	.print img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.zoomed {
		cursor: zoom-out;
		touch-action: none;
	}
	.zoomed span {
		transform: scale(2);
	}
	.caption {
		position: fixed;
		right: 5vw;
		bottom: 4.5rem;
		left: 5vw;
		max-height: 6rem;
		overflow: auto;
		overflow-wrap: anywhere;
		color: white;
		font-size: 0.875rem;
		line-height: 1.25rem;
		text-align: center;
		text-shadow: 0 1px 3px rgb(0 0 0 / 0.8);
	}
	.tool {
		min-width: 2.75rem;
		height: 2.75rem;
		border-radius: 999px;
		background: rgb(0 0 0 / 0.66);
		color: white;
		font-size: 0.75rem;
		font-weight: 600;
		cursor: pointer;
	}
	.tool:focus-visible,
	.print:focus-visible {
		outline: 2px solid white;
		outline-offset: 2px;
		box-shadow: 0 0 0 5px black;
	}
	@media (hover: hover) {
		.tool:hover {
			box-shadow: inset 0 0 0 1px currentColor;
		}
	}
	.tool[aria-pressed='true'] {
		background: white;
		color: black;
	}
	@media (prefers-reduced-motion: no-preference) {
		.tool {
			transition:
				scale 120ms ease-out,
				background-color 120ms,
				color 120ms;
		}
		.tool:active {
			scale: 0.94;
		}
		.print span {
			transition: transform 180ms ease-out;
		}
	}
</style>
