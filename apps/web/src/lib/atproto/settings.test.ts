import { describe, expect, it } from 'vitest';
import { hasCapability } from '@svelte-atproto/oauth/permissions';
import { atmoCollections, collections, scopes, writableCollections } from './settings';

const granted = scopes.join(' ');

describe('sign-in scopes', () => {
	it('grants create, update and delete on every collection Blento writes', () => {
		for (const collection of collections) {
			for (const action of ['create', 'update', 'delete'] as const) {
				expect(hasCapability(granted, { type: 'repo', collection, action })).toBe(true);
			}
		}
	});

	it('asks for page.atmo and accepts writes to it (gated in repo.remote.ts)', () => {
		for (const collection of atmoCollections) {
			for (const action of ['create', 'update', 'delete'] as const) {
				expect(hasCapability(granted, { type: 'repo', collection, action })).toBe(true);
			}
			expect(writableCollections).toContain(collection);
		}
	});

	it('covers uploads and the video service token', () => {
		expect(hasCapability(granted, { type: 'blob', mimeType: 'image/png' })).toBe(true);
		expect(hasCapability(granted, { type: 'blob', mimeType: 'video/mp4' })).toBe(true);
		expect(
			hasCapability(granted, {
				type: 'rpc',
				lxm: 'com.atproto.repo.uploadBlob',
				aud: 'did:web:pds.example#atproto_pds'
			})
		).toBe(true);
	});

	it('asks for nothing else', () => {
		expect(scopes).toHaveLength(5);
		expect(scopes[0]).toBe('atproto');
		// Posting comes from the permission set, not from a repo scope of its own.
		expect(scopes).toContain('include:app.bsky.authCreatePosts');
		expect(granted).not.toContain('app.bsky.feed.post');
		expect(
			hasCapability(granted, {
				type: 'repo',
				collection: 'app.bsky.graph.follow',
				action: 'create'
			})
		).toBe(false);
		expect(writableCollections).toContain('site.standard.document');
		expect(writableCollections).toContain('app.bsky.feed.post');
		expect(writableCollections).not.toContain('site.standard.publication');
		expect(writableCollections.some((c) => c.startsWith('app.blento.'))).toBe(false);
	});
});
