import { describe, expect, it } from 'vitest';
import { layouts } from '../../add-layouts.ts';
import { groupTiles } from '../../add-tiles.ts';
import { HUES, pickerArt, pickerArtKeys } from './art.ts';

// The fixed Content menu, minus tiles that keep a mark: a split's own side and GitHub's logo.
const content = [
	...['link', 'text', 'image', 'button', 'section', 'social'],
	...['gallery', 'video', 'music', 'app-bluesky', 'app-articles', 'app-events'],
	...['friends', 'guestbook', 'status', 'vcard', 'mapLocation', 'clock', 'countdown', 'webtile'],
	...['draw', 'sticker', 'gif', 'fluid-text', 'atmochiPet', 'rpgActor'],
	...['sembleCollection', 'margin', 'recentPopfeedReviews', 'npmxLikes', 'atprotocollections']
];
const all = [
	...pickerArtKeys.tiles.map((key) => pickerArt(key)!),
	...pickerArtKeys.layouts.map((key) => pickerArt(`layout-${key}`, true)!)
];

describe('picker art', () => {
	it('draws every Content tile on the menu', () => {
		expect(groupTiles(content.map((key) => ({ key }))).flatMap((g) => g.entries)).toHaveLength(
			content.length
		);
		for (const key of content) expect(pickerArt(key), key).toBeTruthy();
	});
	it('draws every layout, Header and Profile', () => {
		for (const { id } of layouts) expect(pickerArt(`layout-${id}`, true), id).toBeTruthy();
		for (const id of ['header', 'profile']) expect(pickerArt(`layout-${id}`, true)).toBeTruthy();
	});
	it('leaves other tiles to their existing mark', () => {
		for (const key of ['github', 'split-default', 'app-grain', 'toString'])
			expect(pickerArt(key)).toBeUndefined();
		expect(pickerArt('layout-unknown', true)).toBeUndefined();
	});
	it('gives each item its own accent, not one per group', () => {
		const accent = (key: string) => /var\(--pa-([a-z]+)\)/.exec(pickerArt(key)!)?.[1];
		for (const group of [content.slice(0, 6), content.slice(6, 12), content.slice(20, 26)])
			expect(new Set(group.map(accent)).size, group.join()).toBe(group.length);
	});
	it('is self-contained vector art', () => {
		const ids = all.flatMap((art) => [...art.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
		expect(new Set(ids).size).toBe(ids.length);
		for (const art of all) {
			expect(art).not.toMatch(/https?:|<image|href=|<script|NaN|undefined/);
			for (const [, hue] of art.matchAll(/var\(--pa-([a-z]+)(?:-[sw])?\)/g))
				expect([...HUES, 'ink', 'body', 'plate', 'sun']).toContain(hue);
		}
	});
	it('is stable between renders', () => {
		expect(pickerArt('image')).toBe(pickerArt('image'));
	});
});
