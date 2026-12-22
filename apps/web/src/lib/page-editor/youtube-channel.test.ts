import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { validateRecord } from '@atmo-dev/kit/page';
import { FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { GET } from '../../routes/api/youtube-channel/+server.ts';
import { channelFeed, channelVideos, youtubeChannel } from '../page/youtube-channel.ts';
import { readFeed } from '../page/feed.ts';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { newGuest } from './guest.ts';
import { preview } from './live.ts';
import List from '../atmo/view/List.svelte';
import { listEntries } from '../atmo/view.server.ts';

vi.mock('$app/state', () => ({
	page: { data: {}, url: new URL('https://atmo.page/edit/try'), params: {} }
}));
afterEach(() => vi.unstubAllGlobals());
const id = 'UCabcdefghijklmnopqrstuv';
const url = channelFeed(id)!;
const watch = 'https://www.youtube.com/watch?v=abcd1234XYZ';
it('only recognizes actual channels; watch links and playlists stay separate', () => {
	expect(youtubeChannel(url)).toEqual({ id });
	expect(youtubeChannel(`youtube.com/channel/${id}/videos?si=secret`)).toEqual({ id });
	expect(youtubeChannel('youtube.com/@Example')).toEqual({ handle: 'Example' });
	for (const href of [
		watch,
		'youtube.com/shorts/abcd1234XYZ',
		'youtube.com/playlist?list=a',
		'youtube.com/@Example/evil',
		'youtube.com/channel/UCinvalid',
		'notyoutube.com/@Example',
		'https://user@youtube.com/@Example',
		'youtube.com/feeds/videos.xml?playlist_id=a'
	])
		expect(youtubeChannel(href)).toBeUndefined();
});

function discover(handle: string, site = 'same-origin') {
	const target = new URL('https://atmo.page/api/youtube-channel');
	target.searchParams.set('handle', handle);
	return GET({
		url: target,
		request: new Request(target, {
			headers: { 'x-atmo-discovery': 'youtube', 'sec-fetch-site': site, cookie: 'not-forwarded' }
		})
	} as Parameters<typeof GET>[0]);
}
it('requires a deliberate same-origin action, restricts every hop and returns only a channel ID', async () => {
	const fetcher = vi.fn(
		async (_url: URL, _init: RequestInit) =>
			new Response(
				`<head><link rel="alternate" type="application/rss+xml" href="https://evil.example/feeds/videos.xml?channel_id=${id}"><link rel="alternate" type="application/rss+xml" href="${url}&amp;si=secret"></head>`,
				{ headers: { 'content-type': 'text/html' } }
			)
	);
	vi.stubGlobal('fetch', fetcher);
	expect((await discover('Example', 'cross-site')).status).toBe(403);
	expect((await discover('../evil')).status).toBe(400);
	expect(fetcher).not.toHaveBeenCalled();
	expect(await (await discover('Example')).json()).toEqual({ id });
	const [target, init] = fetcher.mock.calls[0];
	expect(target.href).toBe('https://www.youtube.com/@Example');
	expect(init.redirect).toBe('manual');
	expect(new Headers(init.headers).has('cookie')).toBe(false);
	fetcher.mockResolvedValueOnce(Response.redirect('https://consent.youtube.com/'));
	expect((await discover('Example')).status).toBe(502);
	expect(fetcher).toHaveBeenCalledTimes(2);
	fetcher.mockResolvedValueOnce(
		new Response('<head></head>', { headers: { 'content-type': 'text/html' } })
	);
	expect((await discover('Example')).status).toBe(404);
});

it.each(['grid', 'carousel', 'latest'] as const)(
	'saves only the channel feed, renders safe watch links and thumbnails in %s',
	async (layout) => {
		const doc = newGuest();
		const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
		ed.start('blank');
		ed.addSection('grid');
		const feed = channelVideos(id, layout);
		const result = ed.addFeedRow(feed);
		if ('error' in result) throw new Error(result.error);
		const node = ed.find(result.id)!.node;
		expect(validateRecord(ed.page.value)).toEqual([]);
		ed.undo();
		expect(ed.find(result.id)).toBeFalsy();
		ed.redo();
		expect(readFeed(ed.find(result.id)!.node)).toEqual(feed);
		const fetcher = vi.fn(async () =>
			Response.json({
				feed: { url },
				items: [
					{
						title: 'Older',
						link: 'https://youtu.be/abcd1234AAA',
						publishedAt: '2026-01-03T00:00:00Z'
					},
					{
						title: 'Newest',
						link: 'https://youtube.com/shorts/abcd1234XYZ?si=secret',
						image: 'https://untrusted.example/thumb',
						publishedAt: '2026-01-04T00:00:00Z'
					},
					{
						title: 'Unrelated',
						link: 'https://notyoutube.com/watch?v=abcd1234XYZ',
						publishedAt: '2026-01-05T00:00:00Z'
					}
				]
			})
		);
		vi.stubGlobal('fetch', fetcher);
		const browser = await preview(feed, undefined);
		const rows = await listEntries(node as never, {
			did: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa',
			base: '',
			pages: async () => [],
			sources: { ownerDid: doc.did, fetch: fetcher }
		});
		expect(browser.entries).toEqual(rows);
		expect(rows).toHaveLength(layout === 'latest' ? 1 : 2);
		expect(rows[0]).toMatchObject({
			title: 'Newest',
			href: watch,
			image: 'https://i.ytimg.com/vi/abcd1234XYZ/hqdefault.jpg'
		});
		const html = render(List, { props: { entries: rows, view: feed.presentation } }).body;
		expect(html).toContain(watch);
		expect(html).toContain('i.ytimg.com/vi/abcd1234XYZ/hqdefault.jpg');
		expect(html).not.toMatch(/untrusted|Unrelated|secret|<iframe/);
		expect(JSON.stringify(ed.page.value)).not.toMatch(/Newest|abcd1234XYZ|ytimg/);
	}
);
