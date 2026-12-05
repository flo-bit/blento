import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { EventView } from '@atmo-dev/kit/events';
import type { EditorAdapter } from '@atmo-dev/kit/events-data';

const noWrite = async (): Promise<never> => {
	throw new Error('No writes in navigation tests');
};
const adapter: EditorAdapter = {
	features: { delete: false, recurring: false },
	putRecord: noWrite,
	createRecord: noWrite,
	deleteRecord: noWrite,
	uploadBlob: noWrite,
	getRecord: noWrite,
	resolveHandle: noWrite,
	onSaved: () => {},
	requestLogin: () => {}
};
function eventPage(url: string, uris = [{ uri: url, name: 'Website' }]) {
	return render(EventView, {
		props: {
			adapter,
			viewer: { isLoggedIn: false, did: null },
			pageUrl: new URL('https://blento.app/example/event/r/test'),
			data: {
				actorDid: 'did:plc:example',
				rkey: 'test',
				attendees: { going: [], interested: [] },
				eventData: {
					uri: 'at://did:plc:example/community.lexicon.calendar.event/test',
					did: 'did:plc:example',
					rkey: 'test',
					cid: null,
					name: 'Test event',
					createdAt: '2026-11-08T00:00:00Z',
					startsAt: '2099-01-01T18:00:00Z',
					uris,
					additionalData: { externalSource: { url, rsvpMode: 'external_only' } }
				}
			}
		}
	}).body;
}

describe('installed Kit event navigation patch', () => {
	it.each([
		'javascript:alert(1)',
		'java\nscript:alert(1)',
		'data:text/html,<script>alert(1)</script>',
		'https://user:pass@example.com'
	])('does not expose executable or credential-bearing record URLs: %s', (url) => {
		const body = eventPage(url);
		expect(body).not.toMatch(/href="(?:javascript|data|vbscript):/i);
		expect(body).not.toContain('user:pass@');
		expect(body).not.toContain('Open original event');
		expect(body).not.toContain('>Website<');
	});
	it('preserves equivalent and duplicate links in the installed package', () => {
		const body = eventPage('https://example.com', [
			{ name: 'Website', uri: 'https://example.com' },
			{ name: 'Website', uri: 'https://example.com/' },
			{ name: 'Website', uri: 'https://example.com/' }
		]);
		// Three record links plus the valid external RSVP link.
		expect(body.match(/href="https:\/\/example.com\/"/g)).toHaveLength(4);
	});
	it('keeps valid event and external RSVP links', () => {
		const body = eventPage('https://example.com/rsvp');
		expect(body.match(/href="https:\/\/example.com\/rsvp"/g)).toHaveLength(2);
		expect(body).toContain('RSVP on example.com');
	});
});
