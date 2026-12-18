import { describe, it, expect } from 'vitest';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { leafOf } from './bridge.ts';
import { socialBatch, socialNode } from './social.ts';
import { detectPlatform } from '../page/platforms.ts';
import { readSocial, SOCIAL_PRESET } from '../page/social.ts';
import { maxPastedLinks } from './paste-links.ts';

function editor() {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const repo = new FakeRepo(did);
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	ed.start('blank');
	return ed;
}

describe('social editing', () => {
	it('recognises actual domains and schemes without taking over dedicated cards', () => {
		const ed = editor();
		expect(ed.detect('https://github.com/sol-example')?.element.type.type).toBe('githubProfile');
		expect(ed.detect('https://www.instagram.com/sol.example')?.element.type.type).toBe('bigsocial');
		expect(detectPlatform('https://OPEN.Spotify.COM./artist/example')).toBe('spotify');
		expect(detectPlatform('mailto:sol@example.org')).toBe('mail');
		for (const value of [
			'https://notx.com/',
			'https://github.com.example.org/user',
			'https://example.org/?url=https://bsky.app',
			'https://instagram.com@example.org/',
			'https://example.org/path/discord.gg'
		]) {
			expect(detectPlatform(value)).toBeNull();
			expect(ed.detect(value)?.element.type.type).not.toBe('bigsocial');
		}
	});
	it('inserts a whole batch in one step and retains IDs, duplicate links and distinct looks across undo', () => {
		const ed = editor();
		const group = ed.fitting.find((e) => e.type.type === SOCIAL_PRESET)!;
		const tile = ed.fitting.find((e) => e.type.type === 'bigsocial')!;
		const urls = ['github.com/sol-example', 'https://example.org/shop', 'github.com/sol-example'];
		for (const href of [
			'not-valid',
			urls.join(' ') + ' invalid',
			Array(maxPastedLinks + 1)
				.fill(urls[0])
				.join(' ')
		]) {
			expect(socialBatch(href)).toHaveProperty('error');
			expect(ed.addElement(group, { href })).toHaveProperty('error');
		}
		expect(ed.content).toHaveLength(0);
		ed.addElement(group, { href: urls.join('\n') });
		const node = ed.selectedNode!;
		const current = () => ed.find(node.id)!.node;
		const source = readSocial(node);
		expect(source.links.map((l) => l.platform)).toEqual(['github', 'link', 'github']);
		expect(new Set(source.links.map((l) => l.id)).size).toBe(3);
		ed.undo();
		expect(ed.find(node.id)).toBeFalsy();
		ed.redo();
		expect(current()).toEqual(node);
		ed.setLook(current(), 'soft-square');
		const next = readSocial(current());
		next.links.reverse();
		next.align = 'end';
		next.verticalAlign = 'bottom';
		expect(ed.saveSocial(next, current())).toBeUndefined();
		const body = leafOf(current(), ed.doc, undefined, undefined)?.body;
		expect(body).toMatchObject({ kind: 'social', group: { ...next, look: 'soft-square' } });
		ed.setLook(current(), 'auto');
		expect(current().style).toMatchObject({ look: 'auto' });
		ed.setLook(current());
		expect(current().style).not.toHaveProperty('look');
		ed.undo();
		expect(current().style).toMatchObject({ look: 'auto' });
		ed.undo();
		expect(current().style).toMatchObject({ look: 'soft-square' });
		ed.addElement(tile, { href: 'https://github.com/sol-example', platform: 'github' });
		const single = ed.selectedNode!;
		ed.setLook(single, 'signature');
		expect(ed.editCard(ed.find(single.id)!.node, { title: '@sol-example' })).toBeUndefined();
		expect(
			ed.editCard(ed.find(single.id)!.node, { href: 'https://www.instagram.com/sol.example' })
		).toBeUndefined();
		const saved = ed.find(single.id)!.node;
		expect(saved.content).toMatchObject({
			title: '@sol-example',
			uri: 'https://www.instagram.com/sol.example'
		});
		expect(saved.style).toMatchObject({ look: 'signature' });
		expect(saved.presentation).toMatchObject({ platform: 'instagram' });
		expect(saved.children).toBeUndefined();
	});
	it('keeps imported child metadata, custom art and unknown styling through reorder', () => {
		const ed = editor();
		ed.saveSocial({
			align: 'start',
			verticalAlign: 'center',
			links: [
				{ platform: 'unlisted', href: 'https://notes.example/' },
				{ platform: 'github', href: 'https://github.com/sol-example' }
			]
		});
		const node = structuredClone(ed.selectedNode!);
		const first = node.children![0];
		Object.assign(first.content!, {
			title: 'My notes',
			description: 'Original',
			icon: { image: { ref: { $link: 'demo' } } }
		});
		Object.assign(first.presentation!, { color: { r: 255, g: 238, b: 0 }, future: 'saved' });
		Object.assign(node.style!, { look: 'future', preserve: true });
		const group = readSocial(node);
		group.links.reverse();
		const saved = socialNode(node, group, new Set());
		expect(saved.children![1]).toEqual(first);
		expect(saved.style).toEqual(node.style);
		expect(saved.placement).toEqual(node.placement);
	});
});
