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
			told: false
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
		this.#pump();
	}
	/**
	 * A press on a waiting tile: it starts now. When there is no room, the tile that has run the
	 * longest makes it, in view or not.
	 */
	force(key: object) {
		const entry = this.#entries.get(key);
		if (!entry || entry.state !== 'idle') return;
		entry.wanted = true;
		if (this.live >= this.maxLive) {
			const oldest = [...this.#entries.values()]
				.filter((other) => other !== entry && other.state === 'live')
				.sort((a, b) => Number(a.visible) - Number(b.visible) || a.since - b.since)[0];
			if (!oldest) return;
			oldest.state = 'idle';
			clearTimeout(oldest.timer);
			oldest.slot.evict();
		}
		this.#begin(entry);
	}
	/** It loaded (or is taken to have): another tile may start loading. */
	started(key: object) {
		const entry = this.#entries.get(key);
		if (!entry || entry.state !== 'starting') return;
		clearTimeout(entry.timer);
		entry.state = 'live';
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
			const next = [...this.#entries.values()]
				.filter((entry) => entry.wanted && entry.visible && entry.state === 'idle')
				.sort((a, b) => a.since - b.since)[0];
			if (!next || this.starting >= this.maxStarting) return;
			if (this.live >= this.maxLive) {
				// Room is taken from a tile out of view, the one away the longest. Never from one in view.
				const away = [...this.#entries.values()]
					.filter((entry) => !entry.visible && entry.state !== 'idle')
					.sort((a, b) => a.since - b.since)[0];
				if (!away) return;
				clearTimeout(away.timer);
				away.state = 'idle';
				away.slot.evict();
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
