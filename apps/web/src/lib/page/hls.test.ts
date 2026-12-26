import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const PLAYLIST = 'https://video.test/playlist.m3u8';

const player = {
	loadSource: vi.fn(),
	attachMedia: vi.fn(),
	destroy: vi.fn(),
	on: vi.fn()
};
const supported = vi.fn(() => true);
const loading = vi.fn();

function mockHls() {
	vi.doMock('hls.js', () => {
		loading();
		return {
			default: Object.assign(
				vi.fn(function () {
					return player;
				}),
				{ isSupported: supported, Events: { MANIFEST_PARSED: 'manifest' } }
			)
		};
	});
}

function video(native = false) {
	const el = Object.assign(new EventTarget(), {
		src: '',
		canPlayType: () => (native ? 'maybe' : ''),
		pause: vi.fn(),
		load: vi.fn(),
		removeAttribute: vi.fn()
	});
	return el as typeof el & HTMLMediaElement;
}

const settle = () => new Promise((done) => setTimeout(done, 20));

beforeEach(() => {
	vi.resetModules();
	vi.clearAllMocks();
	supported.mockReturnValue(true);
	vi.stubGlobal('window', new EventTarget());
	mockHls();
});
afterEach(() => vi.unstubAllGlobals());

test('fetches hls.js for a playlist only, and destroys the player on cleanup', async () => {
	const { playHls } = await import('./hls.ts');
	expect(loading).not.toHaveBeenCalled();
	const el = video();
	const ready = vi.fn();
	const stop = playHls(el, PLAYLIST, ready);
	await settle();
	expect(player.loadSource).toHaveBeenCalledWith(PLAYLIST);
	expect(player.attachMedia).toHaveBeenCalledWith(el);
	expect(player.on).toHaveBeenCalledWith('manifest', ready);
	stop();
	expect(player.destroy).toHaveBeenCalledOnce();
});

test('starts nothing when the card is gone before hls.js arrives', async () => {
	const { playHls } = await import('./hls.ts');
	const el = video(true);
	playHls(el, PLAYLIST)();
	await settle();
	expect(player.loadSource).not.toHaveBeenCalled();
	expect(el.src).toBe('');
});

test('plays natively where hls.js is not supported, and lets go of the stream', async () => {
	supported.mockReturnValue(false);
	const { playHls } = await import('./hls.ts');
	const el = video(true);
	const ready = vi.fn();
	const stop = playHls(el, PLAYLIST, ready);
	await settle();
	expect(el.src).toBe(PLAYLIST);
	el.dispatchEvent(new Event('canplay'));
	stop();
	el.dispatchEvent(new Event('canplay'));
	expect(ready).toHaveBeenCalledOnce();
	expect(el.removeAttribute).toHaveBeenCalledWith('src');
});

test('tries again when the connection returns, unless the card is gone', async () => {
	vi.doMock('hls.js', () => {
		throw new Error('offline');
	});
	const { playHls } = await import('./hls.ts');
	playHls(video(), PLAYLIST);
	const stop = playHls(video(), PLAYLIST);
	await settle();
	stop();
	vi.resetModules();
	mockHls();
	window.dispatchEvent(new Event('online'));
	await settle();
	expect(player.loadSource).toHaveBeenCalledOnce();
});
