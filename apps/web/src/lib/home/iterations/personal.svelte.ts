import { getContext, setContext } from 'svelte';
import type { LayoutId } from './SwitcherLayouts.ts';
import { templateLinks, type Identity, type Personal } from './personal.ts';
import type { ListEntry } from '#lib/page/types.ts';

type Source = 'posts' | 'media' | 'blog' | 'events' | 'music';
function sources(layout: LayoutId, profile?: Identity): Source[] {
	switch (layout) {
		case 'blank':
			return [];
		case 'music':
			return ['music'];
		case 'links': {
			const targets = profile && templateLinks(profile);
			return targets && targets.links.length >= targets.slots.length ? [] : ['blog', 'events'];
		}
		case 'blog':
			return ['blog'];
		case 'magazine':
			return ['posts', 'blog'];
		case 'carousel':
		case 'essay':
			return ['media', 'blog'];
		case 'grid':
		case 'gallery':
		case 'mosaic':
			return ['media'];
		default:
			return ['posts'];
	}
}
async function read(did: string, kind: Source, signal: AbortSignal): Promise<Partial<Personal>> {
	if (kind === 'music') {
		const { resolveSource } = await import('@blento/sources');
		const { tealTracks, rockskyTracks } = await import('#lib/page/cards/music/tracks.ts');
		for (const [collection, music, tracks] of [
			['fm.teal.alpha.feed.play', 'recentTealFMPlays', tealTracks],
			['app.rocksky.scrobble', 'recentRockskyPlays', rockskyTracks]
		] as const) {
			const result = await resolveSource(
				{ $type: 'page.atmo.source#repoRecords', collection, limit: 10 },
				{ ownerDid: did, signal }
			);
			if (
				result.status === 'ok' &&
				tracks(result.data.records.filter((r) => r.uri.startsWith(`at://${did}/${collection}/`)))
					.length
			)
				return { music };
		}
		return {};
	}
	const { preview } = await import('#lib/page-editor/live.ts');
	const count = kind === 'posts' || kind === 'media' ? 20 : 5;
	const { entries } = await preview(
		{
			sources: [
				kind === 'media' || kind === 'posts'
					? { kind: 'posts', mediaOnly: kind === 'media', originalsOnly: true, count }
					: { kind, count }
			],
			count
		},
		did,
		signal
	);
	return kind === 'posts' || kind === 'media'
		? { [kind]: entries.filter((e) => e.kind === 'post') }
		: {
				[kind]: entries.filter((e): e is Extract<ListEntry, { kind: 'link' }> => e.kind === 'link')
			};
}

/** A picker/editor lifetime, not a global cache. Changing identity retires all pending reads. */
export class TemplateSession {
	#requests: Partial<Record<Source, Promise<void>>> = {};
	#result = $state.raw<Partial<Personal>>({});
	#controller = new AbortController();
	constructor(
		readonly did: string,
		private load = read
	) {}
	close() {
		this.#controller.abort();
	}
	get data() {
		return this.#result;
	}
	async prepare(layout: LayoutId, profile?: Identity) {
		await Promise.all(
			sources(layout, profile).map((kind) => {
				if (!this.#requests[kind]) {
					const signal = AbortSignal.any([this.#controller.signal, AbortSignal.timeout(4500)]);
					this.#requests[kind] = this.load(this.did, kind, signal)
						.then((value) => {
							if (!signal.aborted) this.#result = { ...this.#result, ...value };
						})
						.catch(() => {});
				}
				return this.#requests[kind];
			})
		);
	}
}

const key = Symbol('template account');
export function templateAccount(identity: () => Identity | undefined) {
	const did = $derived(identity()?.did);
	const session = $derived(did ? new TemplateSession(did) : undefined);
	$effect(() => {
		const active = session;
		return () => active?.close();
	});
	return setContext(key, {
		get current() {
			const account = identity();
			return account && { ...session?.data, ...account };
		},
		async prepare(layout: LayoutId) {
			const active = session;
			await active?.prepare(layout, identity());
			if (active !== session) throw Error('Account changed');
			return this.current;
		}
	});
}
export function useTemplates() {
	return getContext<ReturnType<typeof templateAccount> | undefined>(key);
}
