import { describe, expect, it, vi } from 'vitest';
import { fitFrame, liveTileCap, TileSchedule } from './tile-schedule.ts';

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
		schedule.force(b);
		expect(log.slice(5)).toEqual(['evict a', 'start b']);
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
