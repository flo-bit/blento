<script lang="ts">
	import { contrast } from '@atmo-dev/kit/page-theme';
	import { prefersReducedMotion } from 'svelte/motion';
	import { ink, rgb, swatch, type Choice } from '#lib/page-editor/design/catalog.ts';
	import { layouts, type LayoutId } from './SwitcherLayouts.ts';

	// The dock's second piece, tucked under the round end of the first.
	// Opens a copy of this page in the real editor. Nothing is stored before the click.
	let {
		layout,
		choice,
		busy = $bindable(false)
	}: {
		layout: LayoutId;
		choice: Choice;
		/** From the click until the editor takes over: the dock's colors are inverted. */
		busy?: boolean;
	} = $props();

	// A message is about the layout it was shown for.
	let failed = $state.raw<{ layout: LayoutId; text: string }>();
	const problem = $derived(failed?.layout === layout ? failed.text : '');
	const name = $derived(layouts.find(({ id }) => id === layout)?.name ?? '');

	// The palette's two strong colors: the one that stands out more from the white piece and the
	// page is the fill, the other draws the rings.
	const colors = $derived.by(() => {
		const [paper, , , accent, secondary = accent] = swatch(choice);
		const visible = (fill: string) =>
			Math.min(...[paper, 'ffffff'].map((under) => contrast(rgb(fill), rgb(under))));
		const [fill, ring] =
			visible(accent) >= visible(secondary) ? [accent, secondary] : [secondary, accent];
		return { fill, text: ink(fill), ring: contrast(rgb(fill), rgb(ring)) < 1.4 ? paper : ring };
	});

	export async function edit() {
		if (busy) return;
		busy = true;
		failed = undefined;
		// A copy is often made sooner than the colors have turned; a slower one waits for nothing.
		const turned = new Promise((done) => setTimeout(done, prefersReducedMotion.current ? 0 : 250));
		try {
			const { copyLayout, editSections } = await import('./edit-draft.ts');
			const { addCopy } = await import('./edit-store.ts');
			if (!editSections(layout, location.origin)) {
				busy = false;
				failed = { layout, text: `${name} can’t be opened in the editor yet.` };
				return;
			}
			const label = `${name} · ${choice.design.name}`;
			const from = location.search;
			const copy = await copyLayout(layout, choice, location.origin);
			const id = await addCopy(copy, { name: label, from, created: Date.now() });
			await turned;
			// A full load: the editor's theme and its warning about unsaved work stay its own.
			// Still busy: this page stays in view until the editor's arrives.
			location.assign(`/home-preview/edit/${id}`);
		} catch (cause) {
			console.warn('Homepage copy:', cause);
			busy = false;
			failed = { layout, text: 'Couldn’t make an editable copy. Nothing was saved.' };
		}
	}
</script>

<!-- Back from the editor, the browser may show this page as it was left. -->
<svelte:window onpageshow={(event) => event.persisted && (busy = false)} />

<button
	class={['edit', { busy }]}
	aria-label="Edit a copy of {name}"
	title="Start editing a copy of {name}"
	aria-busy={busy}
	aria-describedby={problem ? 'edit-problem' : undefined}
	style:color={'#' + (busy ? '18181b' : colors.text)}
	onclick={edit}
>
	<span class="piece" style:background={'#' + (busy ? 'ffffff' : colors.fill)}>
		<!-- The color samples' rings, turning out from the join. -->
		<svg class="rings" viewBox="-60 -27 120 54" fill="none" aria-hidden="true">
			{#each Array.from({ length: 6 }, (_, i) => i) as i (i)}
				<ellipse
					rx={31 + i * 2.7}
					ry={27 + i * 2.5}
					transform="rotate({i * 24})"
					stroke={'#' +
						(busy
							? i % 3 === 2
								? '18181b'
								: colors.fill
							: i % 3 === 2
								? colors.text
								: colors.ring)}
				/>
			{/each}
		</svg>
	</span>
	<svg class="arrow" viewBox="0 0 20 20" fill="none" aria-hidden="true">
		<path d="M2 10h16M11 3l7 7-7 7" />
	</svg>
</button>
{#if problem}<p id="edit-problem" role="alert">{problem}</p>{/if}

<style>
	/* It starts at the center of the first piece's round end, under it: that end is the join. */
	.edit {
		position: relative;
		width: 79px;
		margin-left: -27px;
		border-radius: 0 27px 27px 0;
		cursor: pointer;
		pointer-events: auto;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}
	.piece {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: inherit;
	}
	.rings {
		position: absolute;
		top: 0;
		left: -60px;
		width: 120px;
		height: 54px;
		stroke-width: 2.2;
	}
	.piece::after {
		content: '';
		position: absolute;
		inset: 0;
		background: #fff;
		opacity: 0;
		transition: opacity 120ms;
	}
	.edit:hover .piece::after {
		opacity: 0.12;
	}
	.edit:focus-visible {
		outline: none;
	}
	/* Over the colored piece, which would cover an outline. Its left end is under the first piece. */
	.edit:focus-visible::after {
		content: '';
		position: absolute;
		inset: 4px 4px 4px 0;
		border: 2px solid currentColor;
		border-radius: inherit;
	}
	/* In the middle of what shows beside the first piece. */
	.arrow {
		position: absolute;
		top: calc(50% - 10px);
		right: 13px;
		width: 20px;
		height: 20px;
		stroke: currentColor;
		stroke-width: 2.8;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: translate 250ms ease-in-out;
	}
	/* Off it goes, while the colors turn. */
	.busy .arrow {
		translate: 6px 0;
	}
	/* Every part changes together with the first piece, in Switcher.svelte. */
	.edit,
	.piece,
	ellipse {
		transition: 250ms ease-in-out;
		transition-property: color, background-color, stroke;
	}
	.busy {
		cursor: progress;
	}
	@media (prefers-reduced-motion: reduce) {
		.edit,
		.piece,
		.arrow,
		ellipse {
			transition: none;
		}
		.busy .arrow {
			translate: none;
		}
	}
	/* Above the dock, so a long message does not move it. */
	p {
		position: absolute;
		bottom: calc(100% + 10px);
		left: 50%;
		z-index: 2;
		translate: -50% 0;
		width: max-content;
		max-width: calc(100vw - 24px);
		padding: 8px 14px;
		border: 1px solid #18181b20;
		border-radius: 18px;
		background: #fff;
		box-shadow: 0 4px 16px #09090b26;
		font: 13px/1.3 system-ui;
		pointer-events: auto;
	}
</style>
