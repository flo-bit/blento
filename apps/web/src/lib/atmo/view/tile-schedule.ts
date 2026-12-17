/**
 * Which WebTiles on a page run. Every tile in view starts by itself, a few at a time, up to a
 * cap of live tiles. A tile in view never closes for another one that only scrolled in: that one
 * waits, showing its preview, and starts as soon as there is room. A tile out of view gives its
 * room up at once when another needs it, and on its own after a while otherwise.
 *
 * Pure bookkeeping: the component owns the frame, its loading and its timers.
 */
export type TileSlot = {
	/** Begin loading. The slot reports back with `started` or `ended`. */
	start(): void;
	/** Close now, to make room. The slot reports back with `ended`. */
	evict(): void;
	/** It is in view and wanted, and waits for room (`true`), or not any more. */
	waiting?(waiting: boolean): void;
};

type Entry = {
	slot: TileSlot;
	visible: boolean;
	wanted: boolean;
	state: 'idle' | 'starting' | 'live';
	/** What the slot was last told about waiting. */
	told: boolean;
	/** Pressed (Start, a trial): goes before every tile that only scrolled in, until it starts. */
	forced: boolean;
	/** When it was asked for, or last left the view: the order of the queue and of eviction. */
	since: number;
	timer?: ReturnType<typeof setTimeout>;
};

export type ScheduleOptions = {
	maxLive: number;
	/** How many tiles load at once. Starting is the expensive part. */
	maxStarting?: number;
	/** A tile that never reports is counted as started after this long, in ms. */
	startLimit?: number;
	now?: () => number;
};

export class TileSchedule {
	readonly maxLive: number;
	readonly maxStarting: number;
	readonly #startLimit: number;
	readonly #now: () => number;
	readonly #entries = new Map<object, Entry>();
	#clock = 0;

	constructor({ maxLive, maxStarting = 3, startLimit = 8000, now }: ScheduleOptions) {
		this.maxLive = Math.max(1, Math.floor(maxLive));
		this.maxStarting = Math.max(1, Math.floor(maxStarting));
		this.#startLimit = startLimit;
		// A counter, not the time: two calls in one millisecond still have an order.
		this.#now = now ?? (() => ++this.#clock);
	}

	get live() {
		let count = 0;
		for (const entry of this.#entries.values()) if (entry.state !== 'idle') count++;
		return count;
	}
	get starting() {
		let count = 0;
		for (const entry of this.#entries.values()) if (entry.state === 'starting') count++;
		return count;
	}
	/** Whether this tile waits for room: in view and wanted, while every room is taken. */
	waiting(key: object) {
		const entry = this.#entries.get(key);
		return (
			!!entry &&
			!entry.forced &&
			entry.wanted &&
			entry.visible &&
			entry.state === 'idle' &&
			this.live >= this.maxLive
		);
	}

	add(key: object, slot: TileSlot) {
		this.#entries.set(key, {
			slot,
			visible: false,
			wanted: false,
			state: 'idle',
			since: 0,
			told: false,
			forced: false
		});
	}
	remove(key: object) {
		const entry = this.#entries.get(key);
		if (!entry) return;
		clearTimeout(entry.timer);
		this.#entries.delete(key);
		this.#pump();
	}
	/** The tile came into view or left it. */
	seen(key: object, visible: boolean) {
		const entry = this.#entries.get(key);
		if (!entry || entry.visible === visible) return;
		entry.visible = visible;
		if (!visible || entry.state === 'idle') entry.since = this.#now();
		this.#pump();
	}
	/** The tile is to run whenever it is in view (`true`), or not at all (an explicit Stop). */
	want(key: object, wanted: boolean) {
		const entry = this.#entries.get(key);
		if (!entry || entry.wanted === wanted) return;
		entry.wanted = wanted;
		if (wanted) entry.since = this.#now();
		else entry.forced = false;
		this.#pump();
	}
	/**
	 * A press (Start, Try again, a trial in the picker): the tile starts as soon as it can, before
	 * any tile that only scrolled into view. Without room, the tile that has run the longest makes
	 * it, in view or not; while every room is still starting, it is next once one has started.
	 * Returns whether it started now.
	 */
	force(key: object) {
		const entry = this.#entries.get(key);
		if (!entry || entry.state !== 'idle') return false;
		entry.wanted = true;
		entry.forced = true;
		entry.since = this.#now();
		this.#pump();
		return entry.state !== 'idle';
	}
	/** It loaded (or is taken to have): another tile may start loading. */
	started(key: object) {
		const entry = this.#entries.get(key);
		if (!entry || entry.state !== 'starting') return;
		clearTimeout(entry.timer);
		entry.state = 'live';
		entry.forced = false;
		this.#pump();
	}
	/** It closed, for whatever reason: its room is free. */
	ended(key: object) {
		const entry = this.#entries.get(key);
		if (!entry || entry.state === 'idle') return;
		clearTimeout(entry.timer);
		entry.state = 'idle';
		this.#pump();
	}

	#begin(entry: Entry) {
		entry.state = 'starting';
		entry.forced = false;
		entry.since = this.#now();
		const key = [...this.#entries].find(([, value]) => value === entry)?.[0];
		entry.timer = setTimeout(() => key && this.started(key), this.#startLimit);
		entry.slot.start();
	}

	#pump() {
		this.#fill();
		for (const [key, entry] of this.#entries) {
			const waiting = this.waiting(key);
			if (waiting === entry.told) continue;
			entry.told = waiting;
			entry.slot.waiting?.(waiting);
		}
	}

	#fill() {
		for (;;) {
			const idle = [...this.#entries.values()].filter(
				(entry) => entry.state === 'idle' && entry.wanted && (entry.visible || entry.forced)
			);
			// Pressed tiles first, then in the order they were asked for.
			const next = idle.sort((a, b) => Number(b.forced) - Number(a.forced) || a.since - b.since)[0];
			if (!next) return;
			// A press is not held back by how many are loading, only by room.
			if (!next.forced && this.starting >= this.maxStarting) return;
			if (this.live >= this.maxLive) {
				// Room comes from a tile out of view, the one away the longest. For a press, also from
				// the oldest running tile in view. A tile still starting is never closed for another.
				const room = [...this.#entries.values()]
					.filter(
						(entry) =>
							entry !== next &&
							(entry.state === 'live' || (entry.state === 'starting' && !entry.visible)) &&
							(!entry.visible || next.forced)
					)
					.sort((a, b) => Number(a.visible) - Number(b.visible) || a.since - b.since)[0];
				if (!room) return;
				clearTimeout(room.timer);
				room.state = 'idle';
				room.slot.evict();
			}
			this.#begin(next);
		}
	}
}

/** How many tiles a device runs at once: each is a browser process or two (18 to 52 MB). */
export function liveTileCap(
	nav: { deviceMemory?: number; hardwareConcurrency?: number } = globalThis.navigator ?? {},
	phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
) {
	const memory = nav.deviceMemory;
	if (memory !== undefined && memory <= 2) return 3;
	if (phone || (memory !== undefined && memory <= 4)) return 4;
	return 8;
}

export type FrameFit = { width: number; height: number; scale: number };

/**
 * The frame's size in a card. The card decides: the frame fills it, within the range the tile's
 * manifest says it works in. Past its maximum it is centred; under its minimum it is drawn at the
 * minimum and scaled down to fit, so that a small card still shows the whole app.
 */
export function fitFrame(
	box: { width: number; height: number },
	sizing?: { minWidth?: number; minHeight?: number; maxWidth?: number; maxHeight?: number }
): FrameFit {
	const num = (value: unknown, fallback: number) =>
		typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
	const range = (size: number, min: number, max: number) =>
		Math.max(48, Math.min(Math.max(size, min), Math.max(min, max)));
	const width = range(box.width, num(sizing?.minWidth, 0), num(sizing?.maxWidth, Infinity));
	const height = range(box.height, num(sizing?.minHeight, 0), num(sizing?.maxHeight, Infinity));
	const scale = Math.min(1, box.width / width, box.height / height);
	return {
		width: Math.round(width),
		height: Math.round(height),
		scale: scale > 0 ? Math.round(scale * 1000) / 1000 : 1
	};
}

let shared: TileSchedule | undefined;
/** The schedule every WebTile on the page shares. Browser only. */
export const pageSchedule = () => (shared ??= new TileSchedule({ maxLive: liveTileCap() }));

// Tiles the reader stopped, by card and tile, for this page view: switching between editing and
// Preview, or a card drawn again, does not start them.
const stopped = new Set<string>();
export const stoppedTiles = {
	has: (key: string) => stopped.has(key),
	set: (key: string, on: boolean) => void (on ? stopped.add(key) : stopped.delete(key))
};

/**
 * One second try of a start the browser refused (Chromium can refuse a tile's worker once just
 * after others closed). Cancelled with the run it belongs to: a Stop, an eviction or an unmount
 * while it waits leaves nothing to fire later.
 */
export class StartRetry {
	#timer: ReturnType<typeof setTimeout> | undefined;
	#used = false;
	constructor(readonly delay = 1500) {}
	/** Whether this failure gets a second try: once per run, and only for these reasons. */
	takes(code: string | undefined) {
		return !this.#used && (code === 'worker' || code === 'frame');
	}
	arm(again: () => void) {
		this.cancel();
		this.#used = true;
		this.#timer = setTimeout(() => {
			this.#timer = undefined;
			again();
		}, this.delay);
	}
	get pending() {
		return this.#timer !== undefined;
	}
	cancel() {
		clearTimeout(this.#timer);
		this.#timer = undefined;
	}
	/** The tile started: a later failure may be tried again. */
	reset() {
		this.cancel();
		this.#used = false;
	}
}
