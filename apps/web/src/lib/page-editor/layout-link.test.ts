import { describe, it, expect } from 'vitest';
import { FakeRepo, blankDocument } from '@atmo-dev/kit/page-editor/core';
import { layoutCode, readLayout } from '../page/layout-link.ts';
import { newGuest } from './guest.ts';
import { EditorState } from './editor.svelte.ts';
import { kindOf, openEditor } from './document.ts';
import { useLayout, shareLayout } from './layout-link.ts';
import { blockOptions } from '../page/blocks.ts';
function editor() {
	const doc = newGuest();
	return new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
}

describe('Personal layout links', () => {
	it('strips playback settings and cover IDs on both sides of a gift', () => {
		const donor = editor();
		donor.start('links', 'pink', ['https://example.org/song.mp3']);
		const frame = { playAudio: true as const, audioCover: 'foreign-cover', space: 'airy' as const };
		donor.setSectionLook(donor.content[0], frame);
		const code = layoutCode(donor.sections, {})!;
		const raw = atob(code.replaceAll('-', '+').replaceAll('_', '/'));
		expect(raw).not.toMatch(/foreign-cover|playAudio|audioCover/);
		const input = JSON.parse(raw);
		input.parts[0].frame = frame;
		const legacy = btoa(JSON.stringify(input))
			.replaceAll('+', '-')
			.replaceAll('/', '_')
			.replace(/=+$/, '');
		expect(readLayout(legacy)?.parts[0].frame).toEqual({ space: 'airy' });
	});
	it('only reconstructs positions, colors, theme and empty sections, never donor data', () => {
		const donor = editor();
		donor.start('bento', 'violet', ['https://private.example.org']);
		donor.setSiteText('name', 'Never shared');
		donor.setSectionLook(donor.content[0], { name: 'Never shared', surface: 'gradient' });
		donor.setCardColor(donor.content[0].children![0], 'orange');
		const original = donor.content[0].children![0];
		donor.addSection('links', 'collage');
		donor.setBlock(donor.content[1], {
			paper: '#123456',
			ratio: 'portrait',
			pieces: [{ href: 'Never shared', name: 'private.example.org' }]
		});
		donor.addSection('links', 'neighbors');
		donor.setSectionLook(donor.content[2], { hidden: true });
		const code = layoutCode(donor.sections, {
			...donor.doc.site.value.theme,
			bodyFont: { family: 'Nunito' },
			headingFont: { family: 'Source Serif 4' },
			cardRadius: 'sm',
			surface: 'bordered'
		})!;
		const text = atob(code.replaceAll('-', '+').replaceAll('_', '/'));
		for (const word of [
			'Never shared',
			'private.example.org',
			donor.did,
			donor.open,
			original.id,
			'pieces',
			'neighbors',
			'http',
			'blob:'
		])
			expect(text).not.toContain(word);
		const receiver = editor();
		expect(useLayout(receiver, code)).toBe(true);
		expect(receiver.content.map(kindOf)).toEqual(['grid', 'collage']);
		expect(receiver.content[0].children![0].placement).toEqual(original.placement);
		expect(receiver.content[0].children![0].style?.color).toEqual(original.style?.color);
		expect(receiver.content[0].children![0].content).toMatchObject({ text: '' });
		expect(blockOptions(receiver.content[1])).toEqual({ paper: '#123456', ratio: 'portrait' });
		expect(receiver.doc.tasks).toEqual([]);
		expect(receiver.doc.site.value.theme).toMatchObject({
			accent: { name: 'violet' },
			bodyFont: { family: 'Nunito', generic: 'rounded' },
			headingFont: { family: 'Source Serif 4', generic: 'serif' },
			cardRadius: 'sm',
			surface: 'bordered'
		});
		receiver.undo();
		expect(receiver.blank).toBe(true);
	});
	it('publishes the per-page invitation only with consent and never inherits it from a gift', async () => {
		const blank = blankDocument('did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', '3lcqwrgw7yy22');
		const repo = new FakeRepo(blank.did);
		const ed = new EditorState(openEditor(repo.host(), blank), async () => blank);
		ed.start('landing');
		expect(shareLayout(ed, true)).toBe(true);
		expect(ed.page.value.theme).toMatchObject({ shareLayout: true });
		ed.undo();
		expect(ed.page.value.theme).toBeUndefined();
		ed.redo();
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const stored = () => repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(stored().theme).toMatchObject({ shareLayout: true });
		const guest = editor();
		expect(useLayout(guest, layoutCode(ed.sections, stored().theme)!)).toBe(true);
		expect(guest.page.value.theme).toBeUndefined();
		shareLayout(ed, false);
		expect((await ed.core.save()).error).toBeFalsy();
		expect(stored().theme).toBeUndefined();
	});
	it('gifts bounded canvas geometry and type, without inheriting links or hidden navigation on existing sites', () => {
		const donor = editor();
		donor.start('portfolio');
		donor.setBlock(donor.content[0], { photoWidth: 42, gapPx: '20px' });
		donor.setBlock(donor.content[1], {
			gapPx: 0,
			frameHeight: 65,
			stripHeight: 440,
			photoWidth: 90
		});
		const code = layoutCode(donor.sections, {
			header: { layout: 'none', fade: true, url: 'https://private.example.org' },
			bodyLeading: 'airy',
			textMeasure: 'narrow',
			headingTracking: 'tight',
			buttonStyle: 'print'
		})!;
		const receiver = editor();
		expect(useLayout(receiver, code)).toBe(true);
		expect(blockOptions(receiver.content[0])).toMatchObject({ photoWidth: 42 });
		expect(blockOptions(receiver.content[0])).not.toHaveProperty('gapPx');
		expect(blockOptions(receiver.content[1])).toMatchObject({
			gapPx: 0,
			frameHeight: 65,
			stripHeight: 440
		});
		expect(blockOptions(receiver.content[1])).not.toHaveProperty('photoWidth');
		expect(receiver.page.value.theme).toEqual({ header: { layout: 'none', fade: true } });
		expect(receiver.doc.site.value.theme).toMatchObject({
			bodyLeading: 'airy',
			textMeasure: 'narrow',
			headingTracking: 'tight',
			buttonStyle: 'print'
		});
		expect(useLayout(receiver, code)).toBe(true);
		expect(receiver.page.value.theme).toBeUndefined();
	});
	it('an existing draft keeps its pages and site theme', () => {
		const donor = editor();
		donor.start('landing', 'violet');
		const receiver = editor();
		receiver.start('links', 'pink', ['https://example.org']);
		const old = receiver.open;
		const original = receiver.content;
		const theme = receiver.doc.site.value.theme;
		expect(useLayout(receiver, layoutCode(donor.sections, donor.doc.site.value.theme)!)).toBe(true);
		expect(receiver.content.map(kindOf)).toEqual(['hero', 'split', 'accordion']);
		expect(receiver.open).not.toBe(old);
		expect(receiver.doc.site.value.theme).toEqual(theme);
		receiver.undo();
		expect(receiver.open).toBe(old);
		expect(receiver.content).toEqual(original);
	});
	it('rejects invalid versions and excessive input and validates incoming options again', () => {
		const encode = (value: unknown) =>
			btoa(JSON.stringify(value)).replace(/=+$/, '').replaceAll('+', '-').replaceAll('/', '_');
		for (const code of [
			'!',
			'a'.repeat(8001),
			encode({ version: 2, parts: [{ kind: 'links' }] }),
			encode({ version: 1, parts: [{ kind: 'constructor' }] })
		])
			expect(readLayout(code)).toBeUndefined();
		const untrusted = encode({
			version: 1,
			profile: 'malicious',
			design: {
				bodyFont: { family: 'malicious' },
				headingFont: { family: 'Geist', generic: 'malicious' },
				cardRadius: 'malicious',
				surface: 'malicious'
			},
			parts: [
				{
					kind: 'hero',
					frame: { name: 'malicious', color: 'malicious', hidden: true },
					options: { font: 'malicious', height: 'compact', title: 'malicious', href: 'malicious' }
				}
			]
		});
		const result = readLayout(untrusted);
		expect(result?.parts[0].options).toEqual({ height: 'compact' });
		expect(JSON.stringify(result)).not.toContain('malicious');
	});
});
