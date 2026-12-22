import { resolveObjectURL } from 'node:buffer';
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { PAGE_HOST } from '../page/context.ts';
import { VIEWS } from '../page/cards/views.ts';
import { validateRecord, type PageNode } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { toLeaf, type AnyNode } from '../page/bridge/item.ts';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { elementOf, registry } from './registry.ts';
import { importEvent } from './event-import.server.ts';
import { eventFields, eventInstant } from './event-draft.ts';
import { writePageEvent } from './page-event.ts';
import { pageEvent, publicLink } from '../page/cards/event/snapshot.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const event = {
	name: 'Quartet',
	startsAt: '2028-04-04T18:00:00.000Z',
	endsAt: '2028-04-04T19:00:00.000Z',
	timezone: 'Europe/Berlin',
	location: 'Hall'
};
const signal = new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());

it.each([undefined, 'https://lu.ma/quartet'])(
	'saves an editable event in the page with a portable fallback (%s)',
	async (source) => {
		vi.stubGlobal('fetch', async (input: string) => {
			const file = resolveObjectURL(String(input));
			if (!file) throw Error('Local images only');
			return new Response(await file.arrayBuffer(), { headers: { 'Content-Type': file.type } });
		});
		const repo = new FakeRepo(did);
		const host = repo.host();
		host.cards = registry;
		const doc = blankDocument(did, '3lcqwrgw7yy22');
		const ed = new EditorState(openEditor(host, doc), async () => doc);
		ed.start('bento');
		const data = { ...event, ...(source && { source, tickets: 'https://tickets.example/show' }) };
		expect(
			ed.addElement(elementOf('event')!, {
				event: data,
				coverChange: new Blob(
					[
						Uint8Array.from(
							atob(
								'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
							),
							(c) => c.charCodeAt(0)
						)
					],
					{ type: 'image/png' }
				)
			})
		).toHaveProperty('id');
		const id = ed.selected!;
		const node = () => ed.find(id)!.node;
		expect(ed.typeOf(node())?.cardType).toBe('event');
		expect(ed.settingsOf(node()).event).toEqual(data);
		expect(node().content).toMatchObject(
			source
				? { uri: source, title: 'Quartet' }
				: { format: 'plain', text: expect.stringContaining('Quartet') }
		);
		const pending = ed.pageTasks;
		expect(pending).toHaveLength(1);
		ed.setCardColor(node(), 'accent');
		ed.setLabel(node(), 'Concert');
		for (const step of ['undo', 'undo', 'redo', 'redo'] as const) {
			ed[step]();
			expect(ed.pageTasks).toEqual(pending);
		}
		const updated = { ...data, name: 'New name' };
		expect(ed.editCard(node(), { event: updated })).toBeUndefined();
		ed.undo();
		expect(ed.settingsOf(node()).event).toEqual(data);
		ed.redo();
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const record = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(record)).toEqual([]);
		const saved = (record as { sections: AnyNode[] }).sections
			.flatMap((section) => [section, ...(section.children ?? [])])
			.find((node) => node.id === id)!;
		expect(saved.fallback).toMatchObject({ title: 'New name', ...(source && { uri: source }) });
		expect(JSON.stringify(record)).not.toContain('blob:');
		expect(
			toLeaf(saved, { did, todo: [], platformHex: () => undefined, detectPlatform: () => null })
				?.item
		).toMatchObject({
			cardType: 'event',
			cardData: { event: updated, cover: { $type: 'blob', mimeType: 'image/png' } }
		});
		const savedNode = saved as PageNode;
		const preserved = writePageEvent(
			savedNode,
			[],
			ed.open,
			{ event: data, coverChange: undefined },
			[]
		);
		expect(preserved.node?.style).toMatchObject({
			pageEvent: { cover: { image: { mimeType: 'image/png' } } }
		});
		const removed = writePageEvent(savedNode, [], ed.open, { event: data, coverChange: null }, []);
		expect(removed.node?.style).not.toHaveProperty('pageEvent.cover');
		const settings = toLeaf(saved, {
			did,
			todo: [],
			platformHex: () => undefined,
			detectPlatform: () => null
		})!.item.cardData;
		for (const look of ['classic', 'ticket', 'split', 'poster']) {
			const html = render(VIEWS.event, {
				props: {
					node: { id, kind: 'leaf' },
					data: { settings: { ...settings, look } },
					live: undefined,
					editing: false
				},
				context: new Map([[PAGE_HOST, { did, blobUrl: () => 'https://cdn.example/cover.png' }]])
			}).body;
			expect(html).toContain('New name');
			if (source) expect(html).toContain('href="https://tickets.example/show"');
			else expect(html).not.toContain('href=');
		}
		for (const url of ed.eventCovers) URL.revokeObjectURL(url);
	}
);

it('keeps imported precision through a DST fold and rejects local times in the spring gap', () => {
	const accepted = {
		...event,
		startsAt: '2028-10-29T00:30:12.123Z',
		endsAt: '2028-10-29T01:30:45.567Z'
	};
	const draft = eventFields(accepted);
	expect(draft.startsAt).toBe('2028-10-29T02:30');
	expect(draft.endsAt).toBe(draft.startsAt);
	for (const key of ['startsAt', 'endsAt'] as const) {
		expect(eventInstant(draft[key], draft.timezone, accepted[key])).toBe(accepted[key]);
	}
	expect(eventInstant(draft.startsAt, 'UTC', accepted.startsAt)).toBe('2028-10-29T02:30:00.000Z');
	expect(() => eventInstant('2028-03-26T02:30', draft.timezone)).toThrow();
	expect(eventFields({ ...event, endsAt: undefined }).endsAt).toBe('');
});

it('rejects unsafe and secret links before reading, and invalid event ranges', async () => {
	const mock = vi.fn();
	vi.stubGlobal('fetch', mock);
	for (const value of [
		'https://localhost/show',
		'https://127.0.0.1/x',
		'https://a.com/private/calendar.ics',
		'https://lu.ma/abc?tk=foo',
		'https://a.com/%69nvite/foo',
		'https://a.com/show#access',
		'https://u:p@a.com/show',
		'https://example.com:8080/a',
		'https://example.com/ahttps://other.com/b'
	]) {
		expect(publicLink(value)).toBeUndefined();
		await importEvent(value, signal);
	}
	expect(mock).not.toHaveBeenCalled();
	expect(pageEvent({ ...event, endsAt: event.startsAt })).toBeUndefined();
	expect(pageEvent({ ...event, timezone: 'Not/Real' })).toBeUndefined();
});

it('reads provider endpoints and named zone wall times, never raw page URLs', async () => {
	const mock = vi
		.fn()
		.mockResolvedValueOnce(
			Response.json({
				event: {
					name: event.name,
					start_at: event.startsAt,
					end_at: event.endsAt,
					timezone: event.timezone,
					geo_address_info: { address: 'Hall' }
				}
			})
		)
		.mockResolvedValueOnce(
			Response.json({
				name: event.name,
				startAt: event.startsAt,
				endAt: event.endsAt,
				timeZone: event.timezone
			})
		)
		.mockResolvedValueOnce(
			Response.json({
				data: {
					event: {
						title: event.name,
						startTime: '2028-04-04T20:00:00',
						endTime: '2028-04-04T21:00:00',
						venue: { name: 'Hall', area: { ianaTimeZone: event.timezone } }
					}
				}
			})
		);
	vi.stubGlobal('fetch', mock);
	expect(await importEvent('https://lu.ma/quartet', signal)).toEqual(event);
	expect(await importEvent('https://guild.host/events/music', signal)).toMatchObject({
		name: 'Quartet'
	});
	expect(await importEvent('https://ra.co/events/1234', signal)).toEqual(event);
	expect(mock.mock.calls.map(([url]) => String(url))).toEqual([
		'https://api2.luma.com/event/get?event_api_id=quartet',
		'https://guild.host/api/next/events/music',
		'https://ra.co/graphql'
	]);
});

it('reads only a single public calendar or structured event and checks redirects', async () => {
	const calendar =
		'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Quartet\nDTSTART;TZID=Europe/Berlin:20280404T200000\nDTEND;TZID=Europe/Berlin:20280404T210000\nLOCATION:Hall\nBEGIN:VALARM\nSUMMARY:Reminder\nLOCATION:Elsewhere\nEND:VALARM\nend:vevent  \nSUMMARY:Outside\nEND:VCALENDAR';
	const html = `<script type="application/ld+json">${JSON.stringify({ '@graph': [{ '@type': 'MusicEvent', name: event.name, startDate: '2028-04-04T20:00:00+02:00', location: { name: 'Hall' }, offers: { url: 'https://example.com/tickets' } }] })}</script>`;
	const response = (body: string, type = 'text/calendar') =>
		new Response(body, { headers: { 'content-type': type } });
	const mock = vi
		.fn()
		.mockResolvedValueOnce(response(calendar))
		.mockResolvedValueOnce(response(calendar.replace('SUMMARY', 'CLASS:PRIVATE\nSUMMARY')))
		.mockResolvedValueOnce(response(html, 'text/html'))
		.mockResolvedValueOnce(Response.redirect('https://example.com/invite/123'));
	vi.stubGlobal('fetch', mock);
	const read = () => importEvent('https://example.com/show', signal);
	expect(await read()).toEqual(event);
	expect(await read()).toBe('private');
	expect(await read()).toMatchObject({
		name: event.name,
		startsAt: event.startsAt,
		tickets: 'https://example.com/tickets'
	});
	await expect(read()).rejects.toThrow();
	expect(mock).toHaveBeenCalledTimes(4);
});
