import type { Component } from 'svelte';
import type { SectionContentProps } from './types';
import GridSection from './GridSection/GridSection.svelte';
import HeroSection from './HeroSection/HeroSection.svelte';

/**
 * Sections are read-only: pages keep rendering the sections they already have, but the editor
 * only edits cards in grid sections and never adds, removes or reorders sections. Grid and hero
 * are the only types in use; records of any other type are skipped when rendering.
 */
export const SectionComponents: Record<string, Component<SectionContentProps>> = {
	grid: GridSection,
	hero: HeroSection
};
