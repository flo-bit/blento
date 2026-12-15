/**
 * An Atmochi pet (`dev.arigonzalez.atmochi.pet/self`, by Ari Gonzalez, https://atmochi.pet) as the
 * pet card draws it. Only the name, the hatching date, the form and the sprite sheet the owner
 * chose to share leave the record: scores, inventory, gifts and the rest are never read into the
 * page. People edit their own records, so every field is checked. Pure: no network, no clock.
 */
import { isCid, isDid as validDid, isHandle } from '@atcute/lexicons/syntax';
import { safeSrc } from '../../safe.ts';

export const PET_COLLECTION = 'dev.arigonzalez.atmochi.pet';
export const PET_RKEY = 'self';
export const ATMOCHI = 'https://atmochi.pet';

export const petUri = (did: string) => `at://${did}/${PET_COLLECTION}/${PET_RKEY}`;

/** The shared sheet, in the `actor.rpg.sprite` layout: rows face down, left, right and up. */
export type PetSheet = {
	url: string;
	width: number;
	height: number;
	rows: number;
	columns: number;
	frameWidth: number;
	frameHeight: number;
	/** Milliseconds per walk frame. */
	speed: number;
};

export type AtmochiPetData = {
	name: string;
	/** ISO date, when the record has a valid one. */
	hatchedAt?: string;
	form?: string;
	sheet?: PetSheet;
} | null;

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const int = (value: unknown, min: number, max: number): number | undefined =>
	Number.isInteger(value) && (value as number) >= min && (value as number) <= max
		? (value as number)
		: undefined;

const DID = /^did:(plc:[a-z2-7]{24}|web:[a-zA-Z0-9._%-]{1,253}(:[a-zA-Z0-9._%-]{1,253})*)$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;
const FORM = /^[a-z][a-z0-9]{1,31}$/;
const MAX_SHEET_BYTES = 1_000_000;
const DEFAULT_SPEED = 180;

export const isDid = (value: unknown): value is string =>
	typeof value === 'string' && validDid(value) && DID.test(value);

/** The pet's name: one line, no control or invisible formatting characters, 32 characters. */
export function petName(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const clean = value
		.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return Array.from(clean).slice(0, 32).join('').trim() || undefined;
}

/** A stored datetime as an ISO string, or undefined when it is not a real date. */
export function petDate(value: unknown): string | undefined {
	if (typeof value !== 'string' || !DATETIME.test(value)) return undefined;
	const day = value.slice(0, 10);
	const date = new Date(`${day}T00:00:00Z`);
	if (
		!Number.isFinite(date.getTime()) ||
		date.toISOString().slice(0, 10) !== day ||
		value.slice(11, 13) === '24'
	)
		return undefined;
	const time = Date.parse(value);
	return Number.isFinite(time) && time > 0 ? new Date(time).toISOString() : undefined;
}

/** The form as a word to show ("Partypuff"), or undefined for anything that is not one. */
export function petForm(value: unknown): string | undefined {
	if (typeof value !== 'string' || !FORM.test(value)) return undefined;
	return value[0].toUpperCase() + value.slice(1);
}

/**
 * The room of an account on Atmochi, which addresses rooms by handle only. Undefined without a
 * real handle (a DID, `handle.invalid`).
 */
export function roomUrl(handle: unknown): string | undefined {
	if (typeof handle !== 'string') return undefined;
	const name = handle.trim().toLowerCase().replace(/^@/, '');
	if (!isHandle(name) || name.endsWith('.invalid')) return undefined;
	return `${ATMOCHI}/@${name}`;
}

/**
 * The shared sheet with its blob on `endpoint` (the owner's PDS), or undefined when any part of
 * it is missing or does not add up: a PNG blob, frames that fit inside the sheet, at least one
 * row.
 */
export function petSheet(value: unknown, did: string, endpoint: unknown): PetSheet | undefined {
	const sheet = obj(value);
	const blob = obj(sheet.spriteSheet);
	const cid = obj(blob.ref).$link;
	if (blob.$type !== 'blob' || blob.mimeType !== 'image/png') return undefined;
	if (!isCid(cid)) return undefined;
	if (int(blob.size, 1, MAX_SHEET_BYTES) === undefined) return undefined;
	const width = int(sheet.width, 1, 4096);
	const height = int(sheet.height, 1, 4096);
	const rows = int(sheet.rows, 1, 16);
	const columns = int(sheet.columns, 1, 16);
	const frames = int(sheet.frames, 1, 64);
	const frameWidth = int(sheet.frameWidth, 1, 512);
	const frameHeight = int(sheet.frameHeight, 1, 512);
	if (!width || !height || !rows || !columns || !frames || !frameWidth || !frameHeight)
		return undefined;
	if (columns * frameWidth > width || rows * frameHeight > height) return undefined;
	if (frames !== rows * columns) return undefined;
	const origin = pdsOrigin(endpoint);
	if (!origin || !isDid(did)) return undefined;
	return {
		url: `${origin}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${cid}`,
		width,
		height,
		rows,
		columns,
		frameWidth,
		frameHeight,
		speed: int(sheet.animationSpeed, 50, 2000) ?? DEFAULT_SPEED
	};
}

function pdsOrigin(endpoint: unknown): string | undefined {
	if (typeof endpoint !== 'string') return undefined;
	try {
		const url = new URL(endpoint);
		if (url.protocol !== 'https:') return undefined;
		if (url.username || url.password) return undefined;
		return url.origin;
	} catch {
		return undefined;
	}
}

/** What the card shows of a pet record; null when the record is not a pet. */
export function readPet(value: unknown, did: string, endpoint: unknown): AtmochiPetData {
	const record = obj(value);
	if (record.$type !== undefined && record.$type !== PET_COLLECTION) return null;
	const name = petName(record.name);
	if (!name) return null;
	const hatchedAt = petDate(record.hatchedAt);
	const form = petForm(record.form);
	const sheet = petSheet(record.spriteSheet, did, endpoint);
	return {
		name,
		...(hatchedAt && { hatchedAt }),
		...(form && { form }),
		...(sheet && { sheet })
	};
}

/** What reaches the view, checked again: loaded data comes back from storage. */
export function checkedPet(value: unknown): AtmochiPetData {
	const pet = obj(value);
	const name = petName(pet.name);
	if (!name) return null;
	const sheet = obj(pet.sheet);
	const url =
		typeof sheet.url === 'string' && /^https?:\/\//.test(sheet.url)
			? safeSrc(sheet.url)
			: undefined;
	const width = int(sheet.width, 1, 4096);
	const height = int(sheet.height, 1, 4096);
	const rows = int(sheet.rows, 1, 16);
	const columns = int(sheet.columns, 1, 16);
	const frameWidth = int(sheet.frameWidth, 1, 512);
	const frameHeight = int(sheet.frameHeight, 1, 512);
	const ok =
		url &&
		width &&
		height &&
		rows &&
		columns &&
		frameWidth &&
		frameHeight &&
		columns * frameWidth <= width &&
		rows * frameHeight <= height;
	const hatchedAt = petDate(pet.hatchedAt);
	const form = typeof pet.form === 'string' ? petForm(pet.form.toLowerCase()) : undefined;
	return {
		name,
		...(hatchedAt && { hatchedAt }),
		...(form && { form }),
		...(ok && {
			sheet: {
				url,
				width,
				height,
				rows,
				columns,
				frameWidth,
				frameHeight,
				speed: int(sheet.speed, 50, 2000) ?? DEFAULT_SPEED
			} as PetSheet
		})
	};
}

/** "3 days", "5 months", "2 years": how long ago the pet hatched; undefined for a future date. */
export function petAge(hatchedAt: string | undefined, now: number): string | undefined {
	const then = hatchedAt ? Date.parse(hatchedAt) : NaN;
	if (!Number.isFinite(then) || then > now) return undefined;
	const days = Math.floor((now - then) / 86_400_000);
	const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
	if (days < 1) return 'Hatched today';
	if (days < 60) return `${count(days, 'day')} old`;
	if (days < 730) return `${count(Math.floor(days / 30.44), 'month')} old`;
	return `${count(Math.floor(days / 365.25), 'year')} old`;
}

export type Facing = 'down' | 'left' | 'right' | 'up';
const ROWS: Record<Facing, number> = { down: 0, left: 1, right: 2, up: 3 };
/** The walk cycle of the layout: frames 0, 1, 2, 1. */
const WALK = [0, 1, 2, 1];

/** The sheet cell for a facing and a walk step; a sheet with fewer rows or columns stays in it. */
export function frameOf(
	sheet: Pick<PetSheet, 'rows' | 'columns'>,
	facing: Facing,
	step: number | null
): { row: number; column: number } {
	const row = ROWS[facing] < sheet.rows ? ROWS[facing] : 0;
	const still = sheet.columns >= 3 ? 1 : 0;
	if (step === null) return { row, column: still };
	const column = sheet.columns >= 3 ? WALK[step % WALK.length] : step % sheet.columns;
	return { row, column };
}

/** The largest whole-pixel scale at which a frame fits the stage. */
export function petScale(
	sheet: Pick<PetSheet, 'frameWidth' | 'frameHeight'>,
	width: number,
	height: number
): number {
	const fit = Math.min((height * 0.68) / sheet.frameHeight, (width * 0.8) / sheet.frameWidth);
	if (width && height && (width < sheet.frameWidth || height < sheet.frameHeight)) return fit;
	return Math.max(1, Math.min(8, Math.floor(fit)));
}
