import { expect, test, type Page, type Route } from '@playwright/test';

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

/** One second of silence. */
function wav() {
	const rate = 8000;
	const buffer = Buffer.alloc(44 + rate);
	buffer.write('RIFF', 0);
	buffer.writeUInt32LE(36 + rate, 4);
	buffer.write('WAVEfmt ', 8);
	buffer.writeUInt32LE(16, 16);
	buffer.writeUInt16LE(1, 20);
	buffer.writeUInt16LE(1, 22);
	buffer.writeUInt32LE(rate, 24);
	buffer.writeUInt32LE(rate, 28);
	buffer.writeUInt16LE(1, 32);
	buffer.writeUInt16LE(8, 34);
	buffer.write('data', 36);
	buffer.writeUInt32LE(rate, 40);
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
			if (url.origin === 'https://media.plyr.fm')
				return route.fulfill({ headers: cors, contentType: 'audio/wav', body: wav() });
			if (url.origin === 'https://plyr.fm' && url.pathname.startsWith('/embed/'))
				return route.fulfill({ contentType: 'text/html', body: '<p>plyr.fm player</p>' });
			return route.abort();
		}
	);
	await page.goto('/edit/try');
	await page.getByRole('button', { name: 'Start editing' }).click({ timeout: 60_000 });
});

async function add(page: Page, rkey: string) {
	const first = page.getByRole('button', { name: 'Add a card', exact: true });
	if (await first.isVisible()) await first.click();
	else {
		await page.getByRole('button', { name: 'Add', exact: true }).click();
		await page.getByRole('button', { name: 'Card', exact: true }).click();
	}
	await page.getByLabel('Search, or paste a link').fill(`https://plyr.fm/track/${TRACK(rkey)}`);
	await expect(page.getByRole('option').first()).toHaveText(/plyr\.fm song/);
	await page.keyboard.press('Enter');
}
const card = (page: Page) => page.locator('[data-plyr]');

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
	// An unreadable link shows plyr.fm's own player straight away, without autoplay.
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
