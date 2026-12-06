import { describe, expect, it } from 'vitest';
import { hasCapability } from '@svelte-atproto/oauth/permissions';
import { collections, consentOnlyCollections, scopes, writableCollections } from './settings';

const granted = scopes.join(' ');

describe('sign-in scopes', () => {
	it('grants create, update and delete on every collection Blento writes', () => {
		for (const collection of collections) {
			for (const action of ['create', 'update', 'delete'] as const) {
				expect(hasCapability(granted, { type: 'repo', collection, action })).toBe(true);
			}
		}
	});

	it('asks for page.atmo but does not accept writes to it yet', () => {
		for (const collection of consentOnlyCollections) {
			expect(hasCapability(granted, { type: 'repo', collection, action: 'create' })).toBe(true);
			expect(writableCollections).not.toContain(collection);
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
		expect(writableCollections).toEqual([...collections, 'app.bsky.feed.post']);
	});
});
