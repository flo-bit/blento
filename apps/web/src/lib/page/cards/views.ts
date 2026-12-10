/**
 * The card views moved off the legacy `Item` (step 4c), by the legacy card type a node reads as
 * (`readCard(...).cardType`): every kind of that card type draws with it, as before.
 *
 * Imported eagerly here for server rendering (the page is rendered whole); the `CardType.view` of
 * each type loads the same component lazily.
 */
import type { Component } from 'svelte';
import type { CardViewProps } from '@atmo-dev/kit/page';
import type { CardData } from '../context.ts';
import BigSocialView from './bigsocial/BigSocialView.svelte';
import ButtonView from './button/ButtonView.svelte';
import ImageView from './image/ImageView.svelte';
import LinkView from './link/LinkView.svelte';
import SectionView from './section/SectionView.svelte';
import TextView from './text/TextView.svelte';

export type StagedView = Component<CardViewProps<CardData>>;

export const VIEWS: Readonly<Record<string, StagedView>> = {
	link: LinkView,
	image: ImageView,
	text: TextView,
	section: SectionView,
	bigsocial: BigSocialView,
	button: ButtonView
};

/** Lazy views for the registry's `CardType.view`, by legacy card type. */
export const LAZY_VIEWS: Readonly<Record<string, () => Promise<{ default: StagedView }>>> = {
	link: () => import('./link/LinkView.svelte'),
	image: () => import('./image/ImageView.svelte'),
	text: () => import('./text/TextView.svelte'),
	section: () => import('./section/SectionView.svelte'),
	bigsocial: () => import('./bigsocial/BigSocialView.svelte'),
	button: () => import('./button/ButtonView.svelte')
};
