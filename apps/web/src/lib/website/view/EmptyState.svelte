<script lang="ts">
	import GridBaseCard from '#lib/cards/_base/BaseCard/GridBaseCard.svelte';
	import CardView from '#lib/page/cards/CardView.svelte';
	import type { Item, WebsiteData } from '#lib/types.ts';
	import { user } from '#lib/atproto/index.ts';

	let { data }: { data: WebsiteData } = $props();

	let isOwner = $derived(user.isLoggedIn && user.profile?.did === data.did);

	let cards = $derived.by((): Item[] => {
		const items: Item[] = [];

		// Name + "No blento yet" card
		items.push({
			id: 'empty-main',
			x: 0,
			y: 0,
			w: 6,
			h: 2,
			mobileX: 0,
			mobileY: 0,
			mobileW: 8,
			mobileH: 3,
			cardType: 'text',
			color: 'cyan',
			cardData: {
				text: `## No blento yet!`,
				textAlign: 'center',
				verticalAlign: 'center'
			}
		});

		// Bluesky social icon
		items.push({
			id: 'empty-bluesky',
			x: 6,
			y: 0,
			w: 2,
			h: 2,
			mobileX: 0,
			mobileY: 3,
			mobileW: 3,
			mobileH: 3,
			cardType: 'bigsocial',
			cardData: {
				platform: 'bluesky',
				href: `https://bsky.app/profile/${data.handle}`,
				color: '0285FF'
			}
		});

		items.push({
			id: 'empty-instruction',
			x: 0,
			y: 3,
			w: 8,
			h: 1,
			mobileX: 0,
			mobileY: 6,
			mobileW: 8,
			mobileH: 2,
			cardType: 'text',
			color: 'transparent',
			cardData: {
				text: isOwner
					? `This is your page. Add your first card.`
					: `Is this you? Log in to make your page.`,
				textAlign: 'center',
				verticalAlign: 'bottom'
			}
		});

		items.push({
			id: 'empty-login-button',
			x: 0,
			y: 4,
			w: 8,
			h: 1,
			mobileX: 0,
			mobileY: 8,
			mobileW: 8,
			mobileH: 2,
			cardType: 'button',
			color: 'transparent',
			cardData: {
				href: '#login',
				text: isOwner ? `Start editing` : `Log in`
			}
		});

		return items;
	});

	let desktopMaxHeight = $derived(cards.reduce((max, item) => Math.max(max, item.y + item.h), 0));
	let mobileMaxHeight = $derived(
		cards.reduce((max, item) => Math.max(max, item.mobileY + item.mobileH), 0)
	);
</script>

{#each cards as item (item.id)}
	<GridBaseCard {item}>
		<CardView {item} section={{ kind: 'grid' }} legacy={() => undefined} />
	</GridBaseCard>
{/each}

<!-- Spacer for grid height (matches GridBaseCard's mobile/desktop breakpoint) -->
<div
	class="grid-spacer"
	style="--mh: {(mobileMaxHeight / 8) * 100}; --dh: {(desktopMaxHeight / 8) * 100};"
></div>

<style>
	.grid-spacer {
		height: calc(var(--mh) * 1cqw);
	}

	@container grid (width >= 42rem) {
		.grid-spacer {
			height: calc(var(--dh) * 1cqw);
		}
	}
</style>
