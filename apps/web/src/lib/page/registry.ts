/**
 * The card registry (spec §3.3): which card types an app shows and offers. Moves to
 * `@atmo-dev/kit/page-load` with the rest of `lib/page/` (step 5a).
 *
 * - `match`: the type with the highest `priority` whose `match` accepts the node; ties go to the
 *   type registered first. None: `{ type: null, level: 'cell' }`; the node renders its fallback
 *   and is kept as stored.
 * - `offer` narrows creation (`offered`, `fromUrl`, `fromFile`), never rendering.
 */
import type {
	AnyCardType,
	CardCsp,
	CardMatch,
	CardRegistry,
	PageNode,
	ServiceName
} from '@atmo-dev/kit/page';

const NO_MATCH: CardMatch = { type: null, level: 'cell' };

function best<T>(
	types: readonly AnyCardType[],
	pick: (type: AnyCardType) => { value: T; priority: number } | null
): { type: AnyCardType; value: T } | null {
	let found: { type: AnyCardType; value: T; priority: number } | null = null;
	for (const type of types) {
		const hit = pick(type);
		if (hit && (!found || hit.priority > found.priority)) found = { type, ...hit };
	}
	return found && { type: found.type, value: found.value };
}

function build(types: readonly AnyCardType[], keep: (type: AnyCardType) => boolean): CardRegistry {
	const byType = new Map<string, AnyCardType>();
	for (const type of types) {
		if (byType.has(type.type)) throw new Error(`card type registered twice: ${type.type}`);
		byType.set(type.type, type);
	}
	const creatable = () => types.filter((type) => type.create && keep(type));
	const created = <T>(from: (type: AnyCardType) => T | null | undefined) =>
		best(creatable(), (type) => {
			const value = from(type);
			return value == null ? null : { value, priority: type.create?.priority ?? 0 };
		});

	return {
		types,
		match(node: PageNode): CardMatch {
			const hit = best(types, (type) =>
				type.match(node) ? { value: true, priority: type.priority ?? 0 } : null
			);
			return hit ? { type: hit.type, level: hit.type.level } : NO_MATCH;
		},
		byType: (type) => byType.get(type),
		offered(services: Partial<Record<ServiceName, unknown>> | undefined) {
			return creatable().filter((type) => (type.needs ?? []).every((need) => services?.[need]));
		},
		fromUrl(url) {
			const hit = created((type) => type.create?.fromUrl?.(url));
			return hit && { type: hit.type, settings: hit.value };
		},
		fromFile(file) {
			const hit = created((type) => type.create?.fromFile?.(file));
			return hit && { type: hit.type, settings: hit.value };
		},
		csp() {
			const out: Required<CardCsp> = { frame: [], img: [], media: [], connect: [] };
			for (const key of Object.keys(out) as (keyof CardCsp)[]) {
				out[key] = [...new Set(types.flatMap((type) => type.csp?.[key] ?? []))].sort();
			}
			return out;
		},
		offer: (next) => build(types, (type) => keep(type) && next(type))
	};
}

export function createCardRegistry(types: readonly AnyCardType[]): CardRegistry {
	return build(types, () => true);
}
