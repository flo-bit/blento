import { describe, expect, it, vi } from 'vitest';
import { fitFrame, liveTileCap, StartRetry, TileSchedule } from './tile-schedule.ts';

function page(maxLive: number, maxStarting = 3) {
	const schedule = new TileSchedule({ maxLive, maxStarting });
	const log: string[] = [];
	const add = (name: string) => {
		const key = { name };
		schedule.add(key, {
			start: () => log.push(`start ${name}`),
			evict: () => {
				log.push(`evict ${name}`);
			},
			waiting: (on) => log.push(`${on ? 'wait' : 'go'} ${name}`)
		});
		schedule.want(key, true);
		return key;
	};
	return { schedule, log, add };
}

describe('TileSchedule', () => {
	it('starts every tile in view by itself, a few at a time, and more than two at once', () => {
		const { schedule, log, add } = page(8, 3);
		const tiles = ['a', 'b', 'c', 'd', 'e'].map(add);
		for (const key of tiles) schedule.seen(key, true);
		expect(log).toEqual(['start a', 'start b', 'start c']);
		schedule.started(tiles[0]);
		schedule.started(tiles[1]);
		expect(log.slice(3)).toEqual(['start d', 'start e']);
		expect(schedule.live).toBe(5);
	});

	it('never closes a tile in view for one that scrolled in, and takes room from one away', () => {
		const { schedule, log, add } = page(2);
		const [a, b, c] = ['a', 'b', 'c'].map(add);
		schedule.seen(a, true);
		schedule.seen(b, true);
		schedule.started(a);
		schedule.started(b);
		schedule.seen(c, true);
		expect(log).toEqual(['start a', 'start b', 'wait c']);
		expect(schedule.waiting(c)).toBe(true);
		schedule.seen(a, false);
		expect(log.slice(3)).toEqual(['evict a', 'start c', 'go c']);
	});

	it('keeps an explicit Stop, and a press makes room from the oldest', () => {
		const { schedule, log, add } = page(2);
		const [a, b, c] = ['a', 'b', 'c'].map(add);
		for (const key of [a, b, c]) schedule.seen(key, true);
		schedule.started(a);
		schedule.started(b);
		schedule.want(b, false);
		schedule.ended(b);
		expect(log).toEqual(['start a', 'start b', 'wait c', 'start c', 'go c']);
		schedule.seen(b, false);
		schedule.seen(b, true);
		expect(log.filter((line) => line === 'start b')).toHaveLength(1);
		schedule.started(c);
		expect(schedule.force(b)).toBe(true);
		// a, still in view, now waits for room itself.
		expect(log.slice(5)).toEqual(['evict a', 'start b', 'wait a']);
	});

	it('puts a press first when every room is still loading, and never closes a loading tile', () => {
		// A low-memory phone: three rooms, all of them taken by tiles that only scrolled in.
		const { schedule, log, add } = page(3, 3);
		const [a, b, c, d, e] = ['a', 'b', 'c', 'd', 'e'].map(add);
		for (const key of [a, b, c, d, e]) schedule.seen(key, true);
		expect(log).toEqual(['start a', 'start b', 'start c', 'wait d', 'wait e']);
		const mark = () => log.splice(0);
		mark();
		// Start pressed on e (or a trial): nothing still loading is closed for it.
		expect(schedule.force(e)).toBe(false);
		expect(mark()).toEqual(['go e']);
		// The first room to come free goes to the press, before d that scrolled in earlier.
		schedule.started(a);
		expect(mark()).toEqual(['evict a', 'start e', 'wait a']);
		// d is pressed too, and is next.
		expect(schedule.force(d)).toBe(false);
		expect(mark()).toEqual(['go d']);
		schedule.started(b);
		expect(mark()).toEqual(['evict b', 'start d', 'wait b']);
		// A Stop while a press waits takes the press back.
		const f = add('f');
		schedule.seen(f, true);
		expect(schedule.force(f)).toBe(false);
		schedule.want(f, false);
		schedule.started(c);
		expect(log).not.toContain('start f');
	});

	it('takes room from a tile that is still loading out of view', () => {
		const { schedule, log, add } = page(2, 3);
		const [a, b, c] = ['a', 'b', 'c'].map(add);
		schedule.seen(a, true);
		schedule.seen(b, true);
		schedule.seen(a, false);
		schedule.seen(c, true);
		expect(log).toEqual(['start a', 'start b', 'evict a', 'start c']);
	});

	it('counts a tile that never reports as started after its limit', () => {
		vi.useFakeTimers();
		const schedule = new TileSchedule({ maxLive: 4, maxStarting: 1, startLimit: 100 });
		const started: string[] = [];
		const keys = ['a', 'b'].map((name) => {
			const key = {};
			schedule.add(key, { start: () => started.push(name), evict: () => {} });
			schedule.want(key, true);
			schedule.seen(key, true);
			return key;
		});
		expect(started).toEqual(['a']);
		vi.advanceTimersByTime(100);
		expect(started).toEqual(['a', 'b']);
		schedule.remove(keys[0]);
		schedule.remove(keys[1]);
		expect(schedule.live).toBe(0);
		vi.useRealTimers();
	});

	it('runs more tiles on a capable device than on a small phone', () => {
		expect(liveTileCap({ deviceMemory: 8 }, false)).toBe(8);
		expect(liveTileCap({ deviceMemory: 8 }, true)).toBe(4);
		expect(liveTileCap({ deviceMemory: 2 }, false)).toBe(3);
	});
});

describe('fitFrame', () => {
	it('fills the card within the manifest range and scales a small card down', () => {
		expect(fitFrame({ width: 400, height: 500 })).toEqual({ width: 400, height: 500, scale: 1 });
		expect(fitFrame({ width: 900, height: 500 }, { maxWidth: 560 })).toEqual({
			width: 560,
			height: 500,
			scale: 1
		});
		expect(fitFrame({ width: 150, height: 200 }, { minWidth: 300, minHeight: 400 })).toEqual({
			width: 300,
			height: 400,
			scale: 0.5
		});
		expect(fitFrame({ width: 0, height: 0 }).width).toBe(48);
	});
});

describe('StartRetry', () => {
	it('tries once, and a Stop while it waits leaves nothing to fire', () => {
		vi.useFakeTimers();
		const retry = new StartRetry(1500);
		const again = vi.fn();
		expect(retry.takes('content')).toBe(false);
		expect(retry.takes('worker')).toBe(true);
		retry.arm(again);
		expect(retry.pending).toBe(true);
		expect(retry.takes('frame')).toBe(false);
		// The reader presses Stop during "Loading…".
		retry.reset();
		vi.advanceTimersByTime(5000);
		expect(again).not.toHaveBeenCalled();
		expect(retry.pending).toBe(false);
		retry.arm(again);
		retry.cancel();
		vi.advanceTimersByTime(5000);
		expect(again).not.toHaveBeenCalled();
		retry.arm(again);
		vi.advanceTimersByTime(1500);
		expect(again).toHaveBeenCalledOnce();
		vi.useRealTimers();
	});
});
