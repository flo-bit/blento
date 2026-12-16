<script lang="ts">
	// Every card fixture of the corner matrix (e2e/fixtures/corners/cards.ts) in the published
	// renderer (Site → Section → card views), with the size and theme of the URL.
	import { siteTheme } from '#lib/atmo/theme.ts';
	import Site from '#lib/atmo/view/Site.svelte';
	import type { AtmoView, Leaf } from '#lib/page/types.ts';
	import type { WebsiteData } from '#lib/types.ts';
	import { LOADED_KEYS } from '#lib/page/cards/views.ts';
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import { presetsFor } from '#lib/page-editor/canvas/rules.ts';
	import { DID, FIXTURES } from '../../../../e2e/fixtures/corners/cards.ts';
	import { SIZE_CELLS, type State } from './state.ts';

	let { state }: { state: State } = $props();

	/** The size to draw a card at: the preset when its type allows it, else its own. */
	function sizeOf(type: string, own: [number, number]): [number, number] {
		if (state.size === 'default') return own;
		const [w, h] = SIZE_CELLS[state.size];
		const allowed = presetsFor(CardDefinitionsByType[type], false).some(
			(p) => p.w === w && p.h === h
		);
		return allowed ? [w, h] : own;
	}

	const built = $derived.by(() => {
		const loaded: Record<string, unknown> = {};
		const leaves: Leaf[] = [];
		let x = 0,
			y = 0,
			row = 0,
			my = 0;
		FIXTURES.forEach((card, i) => {
			if (state.card !== 'all' && card.type !== state.card) return;
			const id = `c${i}`;
			if (card.loaded !== undefined) {
				const k = LOADED_KEYS[card.type]?.(card.cardData, DID, id);
				if (k === undefined) loaded[card.type] = card.loaded;
				else ((loaded[card.type] ??= {}) as Record<string, unknown>)[k] = card.loaded;
			}
			const [w, h] = sizeOf(card.type, [card.w ?? 4, card.h ?? 2]);
			if (x + w > 8) {
				x = 0;
				y += row;
				row = 0;
			}
			const mw = Math.min(8, w * 2),
				mh = h * 2;
			leaves.push({
				type: 'leaf',
				id,
				item: {
					id,
					cardType: card.type,
					cardData: card.cardData,
					color: state.theme === 'accent' ? 'accent' : card.color,
					x,
					y,
					w,
					h,
					mobileX: 0,
					mobileY: my,
					mobileW: mw,
					mobileH: mh
				},
				body: { kind: 'card' },
				span: { narrow: [mw, mh], wide: [w, h] }
			});
			x += w;
			row = Math.max(row, h);
			my += mh;
		});
		return { loaded, leaves };
	});

	const view: AtmoView = $derived({
		did: DID,
		handle: 'ada.example',
		migrated: true,
		base: '',
		title: 'Cards',
		description: '',
		// The design's own values (fonts, radii, surface, density) with fixed colors.
		theme: siteTheme({
			preset: state.design,
			scheme: state.theme === 'dark' ? 'dark' : 'light',
			accent: { r: 0, g: 166, b: 244, name: 'sky' },
			base: { r: 113, g: 113, b: 123, name: 'zinc' }
		}),
		navigation: [],
		sections: [
			{
				type: 'grid',
				id: 'grid',
				rows: 'square',
				columns: { narrow: 8, wide: 8 },
				placed: true,
				children: built.leaves
			}
		],
		empty: false
	});
	const data = $derived({
		did: DID,
		handle: 'ada.example',
		page: 'blento.self',
		cards: [],
		sections: [],
		publication: {},
		profile: { did: DID, handle: 'ada.example' },
		additionalData: built.loaded,
		updatedAt: 0
	} as unknown as WebsiteData);
</script>

{#key `${state.card}-${state.size}-${state.theme}-${state.design}`}
	<Site {view} {data} />
{/key}
