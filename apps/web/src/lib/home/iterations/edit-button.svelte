<script lang="ts">
	import { contrast } from '@atmo-dev/kit/page-theme';
	import { Button, Modal } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
	import type { Trial } from '#lib/page-editor/guest.ts';
	import { trialEnabled } from '#lib/page-editor/trial-enabled.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { ink, rgb, swatch, type Choice } from '#lib/page-editor/design/catalog.ts';
	import { layouts, type LayoutId } from './SwitcherLayouts.ts';

	// The dock's second piece, tucked under the round end of the first.
	// Opens this starter in the guest editor, as an ordinary draft. Nothing is stored before the click.
	let {
		layout,
		choice,
		busy = $bindable(false),
		onask
	}: {
		layout: LayoutId;
		choice: Choice;
		/** Before a question about the existing draft: whatever is open should close first. */
		onask?: () => void;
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

	// A draft from before stays until someone chooses to replace it.
	let replacing = $state(false);
	// The draft that was there when Replace was offered: Replace replaces only that one.
	let confirmed: Trial | undefined;
	export async function edit(replace = false) {
		if (busy) return;
		busy = true;
		failed = undefined;
		// A copy is often made sooner than the colors have turned; a slower one waits for nothing.
		const turned = new Promise((done) => setTimeout(done, prefersReducedMotion.current ? 0 : 250));
		// Without the guest editor there is nowhere to open a draft: sign in instead, and store nothing.
		if (!trialEnabled) {
			busy = false;
			onask?.();
			atProtoLoginModalState.show();
			return;
		}
		try {
			const { readTrial, trialWriter } = await import('#lib/page-editor/guest.ts');
			const existing = replace ? confirmed : await readTrial().catch(() => undefined);
			confirmed = undefined;
			if (existing && !replace) {
				busy = false;
				confirmed = existing;
				// The open fan would take the first click.
				onask?.();
				replacing = true;
				return;
			}
			const { starter } = await import('./starter.ts');
			const copy = await starter(layout, choice, location.origin);
			// The guest editor keeps each photo as a blob of its own, under a URL it renews.
			const doc = structuredClone(copy.doc);
			const urls: string[] = [];
			for (const task of doc.tasks) {
				if (task.kind !== 'uploadImage') continue;
				const blob = copy.images.get(task.url);
				if (!blob) throw new Error('Photo missing');
				const url = URL.createObjectURL(blob);
				urls.push(url);
				const node = findNode(doc, task.page, task.node);
				if (node?.content && (node.content as { uri?: string }).uri === task.url)
					(node.content as { uri?: string }).uri = url;
				task.url = url;
			}
			try {
				const saved = await trialWriter(existing).write(doc, copy.siteFiles);
				if (!saved) {
					busy = false;
					failed = { layout, text: 'Your draft changed in another tab. Nothing was replaced.' };
					return;
				}
			} finally {
				for (const url of urls) URL.revokeObjectURL(url);
			}
			await turned;
			// A full load: the editor's theme and its warning about unsaved work stay its own.
			// Still busy: this page stays in view until the editor's arrives.
			location.assign('/edit/try');
		} catch (cause) {
			console.warn('Homepage draft:', cause);
			busy = false;
			failed = { layout, text: 'Couldn’t open the editor. Nothing was saved.' };
		}
	}
	function findNode(doc: PageDocument, rkey: string, id: string) {
		const page = doc.pages.find((entry) => entry.rkey === rkey);
		const walk = (nodes: PageNode[] = []): PageNode | undefined => {
			for (const node of nodes) {
				if (node.id === id) return node;
				const inner = walk(node.children as PageNode[] | undefined);
				if (inner) return inner;
			}
		};
		return walk(page?.value.sections as PageNode[] | undefined);
	}
</script>

<!-- Back from the editor, the browser may show this page as it was left. -->
<svelte:window onpageshow={(event) => event.persisted && (busy = false)} />

<button
	class={['edit', { busy }]}
	aria-label="Make it yours: edit {name}"
	title="Make it yours"
	aria-busy={busy}
	aria-describedby={problem ? 'edit-problem' : undefined}
	style:color={'#' + (busy ? '18181b' : colors.text)}
	onclick={() => edit()}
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
<Modal
	bind:open={replacing}
	title="Replace your draft?"
	description="This browser already has a draft from the editor. Starting with {name} replaces it."
>
	<div class="flex justify-end gap-2">
		<Button variant="secondary" href="/edit/try" data-sveltekit-reload>Open my draft</Button>
		<Button
			onclick={() => {
				replacing = false;
				void edit(true);
			}}
		>
			Replace
		</Button>
	</div>
</Modal>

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
	@media (prefers-reduced-motion: no-preference) {
		.edit:active:not(.busy) .arrow {
			translate: 3px 0;
			transition-duration: 70ms;
		}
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
