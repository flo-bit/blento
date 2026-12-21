import { expect, test, type Page, type Route } from '@playwright/test';
import { start } from './fixtures/start.ts';

// The plyr.fm card in the guest editor and its Preview, against a stubbed plyr.fm: it loads
// without a gate, plays only on a press, hands provider-only tracks to plyr.fm's own player and
// keeps the theme's card corners. No other request leaves the page.
const DID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const TRACK = (rkey: string) => `trk_${DID}.${rkey}`;
const CID = 'bafyreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

function track(rkey: string) {
	return {
		object: 'track',
		id: TRACK(rkey),
		legacy_id: null,
		record: { uri: `at://did:plc:${DID}/fm.plyr.track/${rkey}`, cid: CID },
		metadata: { title: `Song ${rkey}`, artist_name: 'Someone', duration_seconds: 1 },
		artist: { did: `did:plc:${DID}`, profile: { handle: 'someone.test' } },
		access: { visibility: 'public', gate: null, space_uri: null, in_discovery: true },
		moderation: { self_labels: [], operator_labels: [], account_labels: [] },
		media: {}
	};
}

/** Silence long enough to pause and seek even on a busy runner. */
function wav() {
	const rate = 8000;
	const length = rate * 8;
	const buffer = Buffer.alloc(44 + length);
	buffer.write('RIFF', 0);
	buffer.writeUInt32LE(36 + length, 4);
	buffer.write('WAVEfmt ', 8);
	buffer.writeUInt32LE(16, 16);
	buffer.writeUInt16LE(1, 20);
	buffer.writeUInt16LE(1, 22);
	buffer.writeUInt32LE(rate, 24);
	buffer.writeUInt32LE(rate, 28);
	buffer.writeUInt16LE(1, 32);
	buffer.writeUInt16LE(8, 34);
	buffer.write('data', 36);
	buffer.writeUInt32LE(length, 40);
	buffer.fill(128, 44);
	return buffer;
}

const cors = { 'access-control-allow-origin': '*' };
const json = (route: Route, body: unknown, status = 200) =>
	route.fulfill({ status, headers: cors, contentType: 'application/json', json: body });

test.beforeEach(async ({ page, baseURL }) => {
	test.setTimeout(150_000);
	const origin = new URL(baseURL!).origin;
	await page.route(
		(url) => url.origin !== origin && /^https?:/.test(url.protocol),
		async (route) => {
			const url = new URL(route.request().url());
			const uri = url.searchParams.get('uri') ?? '';
			const rkey = uri.split('/').pop()!;
			if (url.pathname.endsWith('.getAlbum') || url.pathname.endsWith('.getPlaylist')) {
				const album = url.pathname.endsWith('.getAlbum');
				return json(route, {
					object: album ? 'album' : 'playlist',
					record: { uri },
					metadata: { name: album ? 'First release' : 'Second release' },
					members: ['one', 'two', 'provider'].map((key) => ({
						availability: 'available',
						track: track(key)
					}))
				});
			}
			if (url.pathname.endsWith('.getTrack'))
				return rkey === 'missing'
					? json(route, { error: 'NotFound' }, 404)
					: json(route, track(rkey));
			if (url.pathname.endsWith('.getPlayback'))
				return json(route, {
					object: 'playback',
					track_id: TRACK(rkey),
					record: { uri, cid: CID },
					authorization: { audience: 'anonymous', status: 'granted' },
					availability: {
						status: 'available',
						space: null,
						// `provider`: an authored file the native player does not stream (as plyr.fm
						// serves for many tracks), so only plyr.fm's own player plays it.
						delivery:
							rkey === 'provider'
								? {
										source: 'authored_record',
										integrity: 'unverified',
										media_type: 'mp3',
										url: 'https://media.plyr.fm/media/abc/def'
									}
								: {
										source: 'verified_delivery',
										integrity: 'verified_blob_cid',
										media_type: 'audio/wav',
										url: `https://media.plyr.fm/audio/${rkey}`
									}
					}
				});
			if (url.origin === 'https://media.plyr.fm') {
				// Chromium only makes HTTP audio seekable when the server honors its byte ranges.
				const body = wav();
				const range = /^bytes=(\d+)-/.exec(route.request().headers().range ?? '');
				const start = Number(range?.[1] ?? 0);
				return route.fulfill({
					status: range ? 206 : 200,
					headers: {
						...cors,
						'accept-ranges': 'bytes',
						...(range && { 'content-range': `bytes ${start}-${body.length - 1}/${body.length}` })
					},
					contentType: 'audio/wav',
					body: body.subarray(start)
				});
			}
			if (url.origin === 'https://plyr.fm' && url.pathname.startsWith('/embed/'))
				return route.fulfill({ contentType: 'text/html', body: '<p>plyr.fm player</p>' });
			return route.abort();
		}
	);
});

test('Orbit serves a static sleeve until metadata arrives without starting playback', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const playback: string[] = [];
	page.on('request', (request) => {
		if (/getPlayback|media\.plyr\.fm|plyr\.fm\/embed\//.test(request.url()))
			playback.push(request.url());
	});
	let releaseMetadata!: () => void;
	const waiting = new Promise<void>((resolve) => (releaseMetadata = resolve));
	await page.route('**/fm.plyr.unspecced.getAlbum?*', async (route) => {
		await waiting;
		await route.fallback();
	});
	const response = await page.goto('/?layout=music');
	const sleeve = page.locator('[data-plyr]');
	try {
		expect(await response!.text()).toMatch(/data-plyr="loading"[^]*?David Hawk/);
		await expect(sleeve).toContainText('David Hawk');
		await expect(sleeve.locator('audio,iframe,button')).toHaveCount(0);
		const height = await sleeve.evaluate((el) => el.clientHeight);
		releaseMetadata();
		await expect(sleeve).toContainText('First release');
		await expect(sleeve).not.toContainText('David Hawk');
		expect(await sleeve.evaluate((el) => el.clientHeight)).toBe(height);
		expect(playback).toEqual([]);
	} finally {
		releaseMetadata();
	}
});

test('saved audio rows still play the bundled tracks and remain editable', async ({ page }) => {
	await page.goto('/edit/try');
	await start(page, 'Grid');
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
	// Open an older guest draft, not the current starter. The original MP3s still live here.
	await page.evaluate(async () => {
		const guest = '/src/lib/page-editor/guest.ts';
		const content = '/src/lib/home/iterations/preview-content.ts';
		const { readTrial, trialWriter } = await import(guest);
		const { block, written } = await import(content);
		const saved = await readTrial();
		const doc = structuredClone(saved.doc);
		doc.pages[0].value.sections = [
			block(
				'tracks',
				'links',
				[
					written('transit', 'link', {
						href: 'https://atmo.page/home/preview/music/transit.mp3',
						title: 'Transit · 0:38'
					})
				],
				undefined,
				{ playAudio: true, audioCover: 'preview-orbit' }
			)
		];
		if (!(await trialWriter(saved).write(doc))) throw new Error('Legacy draft not written');
	});
	await page.reload();
	const row = page.locator('[data-node]').filter({ hasText: 'Transit · 0:38' }).last();
	await expect(row).toBeVisible();
	await row.hover();
	await row.getByRole('button', { name: 'Change music' }).click();
	await expect(page.getByRole('textbox', { name: 'URL' })).toHaveValue(/\/transit\.mp3$/);
	await page.keyboard.press('Escape');
	await row.getByRole('button', { name: 'Edit title: Transit · 0:38' }).click();
	const title = page.getByRole('textbox', { name: 'Title', exact: true });
	await expect(title).toBeFocused();
	await expect(title).toHaveValue('Transit · 0:38');
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Change music' })).toHaveCount(0);
	const transit = page.locator('a[href$="/transit.mp3"]');
	await expect(transit).toHaveAttribute('data-track', '');
	await transit.click();
	await expect(transit).toHaveAttribute('data-playing', '');
	await transit.click();
	for (const name of ['near-side', 'transit', 'afterglow']) {
		const asset = await page.request.head(`/home/preview/music/${name}.mp3`);
		expect(asset.ok()).toBe(true);
	}
});

const release = 'https://plyr.fm/album/alb_tebyc5u5qafmrqdmdmdgbb6c.3mkzcirc5wr2s';
for (const mode of ['click', 'drag', 'player', 'player-drag']) {
	test(`Music picker: ${mode} keeps the chosen Look, source, undo and draft`, async ({ page }) => {
		await page.setViewportSize({ width: 1320, height: 1000 });
		await page.goto('/edit/try');
		await start(page, 'Grid');
		const player = mode.startsWith('player');
		if (player) {
			// The explicit Auto player must override Album, including on a drop and after reload.
			await page.getByRole('button', { name: 'Site settings', exact: true }).click();
			const dialog = page.getByRole('dialog');
			await dialog.getByText('Default looks', { exact: true }).click();
			await dialog.getByLabel('Card type').selectOption('plyr-fm-collection');
			await dialog.getByText('Album', { exact: true }).click();
			await expect(dialog.getByText('Use site default', { exact: true })).toBeVisible();
			await page.keyboard.press('Escape');
		}
		if (mode === 'click') await page.locator('[data-section=grid] [data-free]').first().click();
		else await page.locator('[data-plus]').click();
		await page.locator('[data-tile=music]').click();
		await page.getByLabel('Song, album or playlist link').fill(release);
		const option = page
			.getByRole('option')
			.filter({ hasText: player ? 'Add as plyr.fm player' : 'Add as Album' });
		if (mode.endsWith('drag')) {
			await option.hover();
			const r = (await option.boundingBox())!;
			await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
			await page.mouse.down();
			await page.mouse.move(r.x + r.width / 2 - 20, r.y + r.height / 2);
			await expect(page.locator('[data-picker-drag]')).toBeVisible();
			const g = (await page.locator('[data-transfer-grid]').boundingBox())!;
			await page.mouse.move(g.x + g.width * 0.7, g.y + g.height * 0.3, { steps: 8 });
			await page.mouse.up();
		} else await option.click();
		const album = card(page).locator('.album');
		const face = player ? card(page).locator('.surface.compact') : album;
		await expect(face).toBeVisible();
		await page.getByTitle('Undo', { exact: true }).click();
		await expect(card(page)).toHaveCount(0);
		await page.getByTitle('Redo', { exact: true }).click();
		await expect(face).toBeVisible();
		await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
		await page.reload();
		await expect(face).toBeVisible();
		if (player) {
			await card(page)
				.locator('xpath=ancestor::*[@data-node][1]')
				.click({ position: { x: 10, y: 25 } });
			await page.getByRole('button', { name: 'Settings', exact: true }).click();
			await page.getByText('Album', { exact: true }).click();
			await expect(album).toBeVisible();
			await page.keyboard.press('Escape');
		}
		await card(page).locator('xpath=ancestor::*[@data-node][1]').hover();
		await page.getByRole('button', { name: 'Change music' }).click();
		const field = page.getByRole('dialog').locator('input[type=url]');
		await expect(field).toHaveValue(release.replace('/album/', '/embed/album/'));
		const replacement = `https://plyr.fm/playlist/pls_${DID}.3changed`;
		await field.fill(replacement);
		await field.press('Enter');
		await expect(album).toContainText('Second release');
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'Preview', exact: true }).click();
		await expect(album.locator('a')).toHaveAttribute('href', replacement);
		await album.getByRole('button', { name: 'Play Song one', exact: true }).click();
		await expect(album.getByRole('button', { name: 'Pause Song one', exact: true })).toBeVisible();
	});
}

test('Album uses the shared native queue and hands off provider-only tracks without autoplay', async ({
	page
}) => {
	const playback: string[] = [];
	page.on('request', (request) => {
		if (/getPlayback|\/audio\//.test(request.url())) playback.push(request.url());
	});
	await page.goto('/?layout=music');
	await expect(page.locator('.album')).toContainText('First release');
	await expect(page.locator('.album')).toContainText('3 tracks · 0:03');
	await page.getByRole('button', { name: 'Start editing: Music' }).click();
	await expect(card(page)).toHaveAttribute('inert', '');
	await add(page, 'other');
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	const album = page.locator('.album');
	const other = page.getByRole('button', { name: 'Play Song other', exact: true });
	await expect(other).toBeVisible();
	await expect(album.getByRole('button', { name: 'Play Song one by Someone' })).toBeVisible();
	expect(playback).toEqual([]);
	await album.getByRole('button', { name: 'Play Song two by Someone' }).press('Enter');
	await album.getByRole('button', { name: 'Pause Song two', exact: true }).click();
	await expect(album.getByRole('slider')).toBeEnabled();
	await album.getByRole('slider').press('ArrowRight');
	await expect(album.getByRole('slider')).not.toHaveValue('0');
	await other.click();
	await expect(album.getByRole('slider')).toBeDisabled();
	await album.getByRole('button', { name: 'Play Song provider by Someone' }).click();
	const frame = page.locator('iframe[title="plyr.fm player"]');
	await expect(frame).toHaveAttribute('src', /plyr\.fm\/embed\/album\/alb_/);
	expect(await frame.getAttribute('allow')).not.toContain('autoplay');
	await other.click();
	await expect(frame).toHaveCount(0);
	await expect(album).toBeVisible();
});

test('unavailable album metadata is inert in the editor and needs a press on public pages', async ({
	page
}) => {
	await page.route('**/fm.plyr.unspecced.getAlbum?*', (route) => route.abort());
	await page.goto('/?layout=music');
	await expect(card(page)).toHaveAttribute('data-plyr', 'fallback');
	await expect(card(page).locator('iframe')).toHaveCount(0);
	await page.getByRole('button', { name: 'Start editing: Music' }).click();
	await expect(card(page)).toHaveText('plyr.fm preview unavailable');
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await card(page).getByRole('button', { name: 'Load plyr.fm player' }).click();
	await expect(card(page).locator('iframe')).toHaveAttribute('src', /plyr\.fm\/embed\/album\/alb_/);
});

async function add(page: Page, rkey: string) {
	if (page.url() === 'about:blank') {
		await page.goto('/edit/try');
		await start(page, 'Grid');
	}
	const first = page.getByRole('button', { name: 'Add a card', exact: true });
	if (await first.isVisible()) await first.click();
	else await page.locator('[data-plus]').click();
	await page.getByLabel('Search, or paste a link').fill(`https://plyr.fm/track/${TRACK(rkey)}`);
	await expect(page.getByRole('option').first()).toHaveText(/plyr\.fm song/);
	await page.keyboard.press('Enter');
}
const card = (page: Page) => page.locator('[data-plyr]');

for (const width of [390, 820, 1360]) {
	test.describe(`Music action at ${width}px`, () => {
		test.use({ viewport: { width, height: 900 }, hasTouch: width < 1000 });
		test('opens only the source editor and leaves Preview alone', async ({ page }) => {
			await add(page, 'one');
			await page.keyboard.press('Escape');
			const edit = page.getByRole('button', { name: 'Change music' });
			if (width < 1000) {
				// Escape cleared the selection. Touch has no hover to reveal the action.
				await card(page)
					.locator('xpath=ancestor::*[@data-node][1]')
					.tap({ position: { x: 16, y: 30 } });
				await edit.tap();
			} else {
				await card(page).locator('xpath=ancestor::*[@data-node][1]').hover();
				await expect(edit).toHaveCSS('opacity', '1');
				await edit.press('Enter');
			}
			await expect(page.getByRole('dialog').locator('input[type="url"]')).toBeVisible();
			await expect(page.locator('audio')).toHaveCount(0);
			await page.keyboard.press('Escape');
			await page.getByRole('button', { name: 'Preview', exact: true }).click();
			await expect(edit).toHaveCount(0);
			await expect(card(page)).toHaveAttribute('data-plyr', 'native');
		});
	});
}

test('loads at once, plays only when pressed and keeps square and round corners', async ({
	page
}) => {
	await add(page, 'one');
	// The editor shows the player at once, behind the canvas's pointer guard.
	await expect(card(page)).toHaveAttribute('data-plyr', 'native');
	await expect(card(page)).toHaveCSS('pointer-events', 'none');
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await expect(card(page)).toHaveAttribute('data-plyr', 'native');
	await expect(page.getByRole('button', { name: /^Load / })).toHaveCount(0);
	await expect(card(page).locator('iframe')).toHaveCount(0);
	const play = page.getByRole('button', { name: 'Play Song one' });
	await expect(play).toBeVisible();
	await expect
		.poll(() => page.evaluate(() => [...document.querySelectorAll('audio')].length))
		.toBe(0);
	await play.click();
	await expect(page.getByRole('button', { name: /^(Pause|Play) Song one/ })).toBeVisible();

	// The theme's card radius is the only corner, whatever it is.
	for (const radius of ['0px', '40px']) {
		await page.evaluate((radius) => {
			document.getElementById('radius')?.remove();
			const style = Object.assign(document.createElement('style'), { id: 'radius' });
			style.textContent = `[data-atmo-site] { --theme-card-radius: ${radius} !important; }`;
			document.head.append(style);
		}, radius);
		const corners = await card(page).evaluate((element) => {
			const surface = element.querySelector('.surface')!;
			const clip = element.closest('.card-inner')!;
			return {
				surface: getComputedStyle(surface).borderTopLeftRadius,
				background: getComputedStyle(surface).backgroundColor,
				card: getComputedStyle(clip).borderTopLeftRadius,
				overflow: getComputedStyle(clip).overflow
			};
		});
		expect(corners).toEqual({
			surface: '0px',
			background: 'rgba(0, 0, 0, 0)',
			card: expect.stringMatching(radius === '0px' ? /^0px$/ : /^[1-9]/),
			overflow: 'hidden'
		});
	}
});

test("hands a provider-only track to plyr.fm's player and falls back when unreadable", async ({
	page
}) => {
	await add(page, 'provider');
	await add(page, 'missing');
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	const [provider, missing] = [card(page).first(), card(page).last()];
	// An unreadable link never loads a third-party frame without a press.
	await expect(missing).toHaveAttribute('data-plyr', 'fallback');
	await expect(missing.locator('iframe')).toHaveCount(0);
	await missing.getByRole('button', { name: 'Load plyr.fm player' }).click();
	await expect(missing).toHaveAttribute('data-plyr', 'frame');
	const frame = missing.locator('iframe');
	await expect(frame).toHaveAttribute('src', `https://plyr.fm/embed/track/${TRACK('missing')}`);
	expect(await frame.getAttribute('allow')).not.toContain('autoplay');
	// A track plyr.fm streams only itself: pressing play opens its player in the card.
	await expect(provider).toHaveAttribute('data-plyr', 'native');
	await provider.getByRole('button', { name: 'Play Song provider' }).click();
	await expect(provider).toHaveAttribute('data-plyr', 'frame');
	await expect(provider.locator('iframe')).toHaveAttribute(
		'src',
		`https://plyr.fm/embed/track/${TRACK('provider')}`
	);
});
