import {
	ITEM,
	cid,
	who,
	rendition,
	type Pin,
	type PinArt,
	type Rendition
} from '#lib/page/sticker-pin.ts';
export { ITEM, pin, type Pin, type PinArt, type Rendition } from '#lib/page/sticker-pin.ts';
import type { PageHost, RepoRecord } from '@atmo-dev/kit/page';
import { readStickerMaterial } from '@atmo-dev/kit/stickers-data';

const PACK = 'blue.moji.packs.pack';
const MEMBER = 'blue.moji.packs.packitem';
type Option = Omit<Pin, 'rendition'> & {
	sticker?: Rendition;
	inline?: Rendition;
	previewUrl: string;
};
export type Provider = (query: {
	source: 'saved' | 'created' | 'explore';
	query: string;
	cursor?: string;
	signal: AbortSignal;
}) => Promise<{ items: Option[]; cursor?: string }>;
const obj = (v: unknown): Record<string, unknown> =>
	v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
function format(value: unknown, size: 128 | 512) {
	for (const type of ['png', 'webp']) {
		const blob = obj(obj(value)[`${type}_${size}`]);
		if (
			blob.$type !== 'blob' ||
			blob.mimeType !== `image/${type}` ||
			typeof blob.size !== 'number' ||
			!Number.isInteger(blob.size) ||
			blob.size < 1 ||
			blob.size > size * 1000
		)
			continue;
		const ref = rendition({ cid: obj(blob.ref).$link, mimeType: blob.mimeType });
		if (ref) return ref;
	}
}
export function option(
	record: RepoRecord,
	preview: (did: string, cid: string) => string
): Option | undefined {
	const { uri, cid: id } = record;
	const owner = who(uri, ITEM);
	const value = obj(record.value);
	// No gallery index here. Don't surface copied artwork with an unchecked origin,
	// self-labelled or adult content, or arbitrary addresses supplied by a record.
	if (
		!owner ||
		!cid(id) ||
		value.$type !== ITEM ||
		value.copyOf !== undefined ||
		value.labels !== undefined ||
		value.adultOnly === true ||
		value.isAdult === true
	)
		return;
	const formats = obj(value.formats);
	if (formats.$type !== `${ITEM}#formats_v1` && formats.$type !== `${ITEM}#formats_v0`) return;
	const sticker = format(value.stickerFormats, 512);
	if (
		value.stickerFormats !== undefined &&
		(!sticker || obj(value.stickerFormats).$type !== `${ITEM}#stickerFormats_v0`)
	)
		return;
	const inline = format(formats, 128);
	const small = inline ?? sticker;
	if (!small) return;
	const name = typeof value.name === 'string' ? value.name.slice(0, 160) : owner.rkey;
	const alt = typeof value.alt === 'string' ? value.alt.slice(0, 500) : '';
	return { uri, cid: id, name, alt, sticker, inline, previewUrl: preview(owner.did, small.cid) };
}
/** Atmo Stickers /api/explore returns ItemViews, not repo records. Recheck
 * identity and the same blob limits as Saved/Created; ignore supplied URLs. */
export function exploreOption(input: unknown, preview: (did: string, cid: string) => string) {
	const view = obj(input);
	const { uri, cid: id, did, rkey, name, alt } = view;
	const owner = who(uri, ITEM);
	if (
		!owner ||
		typeof uri !== 'string' ||
		owner.did !== did ||
		owner.rkey !== rkey ||
		!cid(id) ||
		typeof name !== 'string' ||
		typeof alt !== 'string'
	)
		return;
	const { inline, sticker } = obj(view.renditions);
	function slot(image: unknown, size: 128 | 512) {
		return { [obj(image).mimeType === 'image/png' ? `png_${size}` : `webp_${size}`]: image };
	}
	return option(
		{
			uri,
			cid: id,
			value: {
				$type: ITEM,
				name,
				alt,
				copyOf: view.copyOf,
				labels: view.labels,
				adultOnly: view.adultOnly,
				isAdult: view.isAdult,
				formats: { $type: `${ITEM}#formats_v1`, ...slot(inline, 128) },
				stickerFormats:
					sticker === undefined
						? undefined
						: {
								$type: `${ITEM}#stickerFormats_v0`,
								...slot(sticker, 512)
							}
			}
		},
		preview
	);
}

export async function resolvePin(
	ref: Pin,
	get: PageHost['repo']['getRecord'],
	preview: (did: string, cid: string) => string
): Promise<PinArt | undefined> {
	const owner = who(ref.uri, ITEM);
	if (!owner) return;
	const record = await get(owner.did, ITEM, owner.rkey);
	if (!record || record.uri !== ref.uri || record.cid !== ref.cid) return;
	const current = option(record, preview);
	if (
		current &&
		[current.inline, current.sticker].some(
			(r) => r?.cid === ref.rendition.cid && r.mimeType === ref.rendition.mime
		)
	)
		return {
			src: preview(owner.did, ref.rendition.cid),
			// An Atmo extension on the item. Unknown or missing recipes read as Matte.
			material: readStickerMaterial(obj(record.value).material)
		};
}

/** A short-lived library, scoped to a single open picker. Reading never mutates a pack. */
export function library(
	did: string,
	repo: PageHost['repo'],
	preview: (did: string, cid: string) => string
): Provider {
	let own: Promise<RepoRecord[]> | undefined;
	let saved: Promise<string[]> | undefined;
	const fetched = new Map<string, Promise<RepoRecord | null>>();
	async function membership() {
		const packs = await repo.listRecords(did, PACK, { limit: 200 });
		const saved = new Set(
			packs
				.filter((p) => who(p.uri, PACK)?.did === did && obj(p.value).pinkAtmoSaved === true)
				.map((p) => p.uri)
		);
		if (!saved.size) return [];
		const memberships = await repo.listRecords(did, MEMBER, { limit: 500 });
		return [
			...new Set(
				memberships.flatMap((m) => {
					const { pack, subject } = obj(m.value);
					return who(m.uri, MEMBER)?.did === did &&
						typeof pack === 'string' &&
						saved.has(pack) &&
						typeof subject === 'string' &&
						who(subject, ITEM)
						? [subject]
						: [];
				})
			)
		];
	}
	return async ({ source, query, cursor, signal }) => {
		if (source === 'explore') return { items: [] };
		const items: Option[] = [];
		const filter = query.trim().toLowerCase();
		const sourceRows =
			source === 'created'
				? await (own ??= repo.listRecords(did, ITEM, { limit: 500 }))
				: await (saved ??= membership());
		let index = cursor && /^\d{1,4}$/.test(cursor) ? Number(cursor) : 0;
		while (index < sourceRows.length && items.length < 24) {
			signal.throwIfAborted();
			const rows = sourceRows.slice(index, index + Math.min(4, 24 - items.length));
			index += rows.length;
			const records = await Promise.all(
				rows.map((row) => {
					if (typeof row !== 'string') return who(row.uri, ITEM)?.did === did ? row : null;
					const owner = who(row, ITEM)!;
					if (!fetched.has(row))
						fetched.set(
							row,
							repo
								.getRecord(owner.did, ITEM, owner.rkey)
								.then((record) => (record?.uri === row ? record : null))
								.catch(() => null)
						);
					return fetched.get(row);
				})
			);
			for (const row of records) {
				const result = row && option(row, preview);
				if (result && `${result.name} ${result.alt}`.toLowerCase().includes(filter))
					items.push(result);
			}
		}
		signal.throwIfAborted();
		return { items, cursor: index < sourceRows.length ? String(index) : undefined };
	};
}
