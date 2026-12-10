/**
 * The node-native editor over every site of the card-usage snapshot (packages/legacy-migrate/scripts/
 * snapshot.ts). Skipped when the snapshot is not on this machine; `BLENTO_SNAPSHOT` points at it.
 *
 * 1. Opening a page and committing it without edits leaves the records exactly as `migrate()`
 *    gave them, byte for byte, with the same write-step tasks.
 * 2. For every card kind, one scripted edit of its settings changes that node only, and the
 *    page still validates.
 * 3. Moving a card changes its placement only.
 *
 * `ROUNDTRIP_REPORT=<file>` writes the counts per kind as JSON.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { cardNode, migrate } from '@blento/legacy-migrate';
import '#lib/cards/index.ts';
import { CardDefinitionsByType } from '#lib/cards/index.ts';
import { detectPlatform, platformsData } from '#lib/cards/social/BigSocialCard/index.ts';
import {
	listRepos,
	readRepo,
	SNAPSHOT
} from '../../../../../../packages/legacy-migrate/scripts/snapshot.ts';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import { NodeCard, PageCards, type CardContext } from './document.svelte.ts';
import { docFromMigration, sectionsOf, type EditorDoc } from './tree.ts';

type Data = Record<string, unknown>;

const ctx = (did: string): CardContext => ({
	did,
	platformHex: (platform) => platformsData[platform]?.hex,
	detectPlatform,
	known: (type) => type in CardDefinitionsByType
});

/** One edit per kind: what a person would change in its settings. */
const EDITS: Record<string, (data: Data) => void> = {
	text: (d) => (d.text = `${d.text ?? ''} edited`),
	section: (d) => (d.text = `${d.text ?? ''} edited`),
	'fluid-text': (d) => (d.text = 'edited'),
	link: (d) => (d.title = 'Edited title'),
	embedLink: (d) => (d.title = 'Edited title'),
	recordLink: (d) => (d.label = 'Edited'),
	fallback: (d) => (d.title = 'Edited title'),
	image: (d) => (d.alt = 'Edited alt'),
	bigsocial: (d) => (d.href = 'https://github.com/edited'),
	germ: (d) => (d.label = 'Edited caption'),
	button: (d) => (d.text = 'Edited'),
	mapLocation: (d) => (d.name = 'Edited place'),
	youtubeVideo: (d) => {
		d.youtubeId = 'dQw4w9WgXcQ';
		d.href = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
	},
	'spotify-list-embed': (d) => (d.spotifyId = 'edited0id'),
	'apple-music-embed': (d) => (d.appleMusicId = 'edited-id'),
	'bandcamp-embed': (d) => (d.href = 'https://edited.bandcamp.com/album/x'),
	'soundcloud-embed': (d) => (d.href = 'https://soundcloud.com/edited/track'),
	'plyr-fm': (d) => (d.href = 'https://plyr.fm/embed/track/1'),
	'plyr-fm-collection': (d) => (d.href = 'https://plyr.fm/embed/playlist/abc-123'),
	livestreamEmbed: (d) => (d.href = 'https://stream.place/embed/edited.bsky.social'),
	gif: (d) => (d.alt = 'Edited'),
	embed: (d) => (d.href = 'https://example.com/edited'),
	blueskyPost: (d) => (d.label = 'Edited'),
	event: (d) => (d.label = 'Edited'),
	'grain-gallery': (d) => (d.label = 'Edited'),
	sembleCollection: (d) => (d.label = 'Edited'),
	rpgActor: (d) => (d.label = 'Edited'),
	statusphere: (d) => (d.emoji = '🎉'),
	bufoStatus: (d) => (d.label = 'Edited'),
	latestLivestream: (d) => (d.href = 'https://stream.place/edited.bsky.social'),
	publicationList: (d) => (d.label = 'Edited'),
	latestPost: (d) => (d.label = 'Edited'),
	blueskyFeed: (d) => (d.label = 'Edited'),
	friends: (d) => (d.friends = ['did:plc:edited']),
	guestbook: (d) => (d.label = 'Edited'),
	recentPopfeedReviews: (d) => (d.label = 'Edited'),
	recentTealFMPlays: (d) => (d.label = 'Edited'),
	recentRockskyPlays: (d) => (d.label = 'Edited'),
	upcomingEvents: (d) => (d.label = 'Edited'),
	upcomingRsvps: (d) => (d.label = 'Edited'),
	npmxLikes: (d) => (d.label = 'Edited'),
	atprotocollections: (d) => (d.label = 'Edited'),
	margin: (d) => (d.showHighlights = d.showHighlights === false),
	githubProfile: (d) => (d.user = 'edited'),
	githubContributors: (d) => (d.layout = d.layout === 'cinema' ? 'grid' : 'cinema'),
	listenbrainzNowPlaying: (d) => (d.label = 'Edited'),
	listenbrainzRecentListens: (d) => (d.label = 'Edited'),
	rssFeed: (d) => (d.itemCount = 7),
	clock: (d) => (d.timezone = 'Europe/Berlin'),
	countdown: (d) => (d.targetDate = '2030-01-01T00:00:00.000Z'),
	draw: (d) => (d.label = 'Edited'),
	vcard: (d) => (d.displayName = 'Edited'),
	video: (d) => (d.label = 'Edited'),
	blueskyMedia: (d) => (d.label = 'Edited'),
	'dino-game': (d) => (d.label = 'Edited'),
	tetris: (d) => (d.label = 'Edited'),
	list: (d) => (d.label = 'Edited'),
	group: (d) => (d.label = 'Edited'),
	document: (d) => (d.label = 'Edited')
};

const json = (value: unknown) => JSON.stringify(value);

/** Everything in `part` is in `whole` with the same value; `whole` may hold more (kept fields). */
function covers(whole: unknown, part: unknown): boolean {
	if (part === undefined) return true;
	if (Array.isArray(part)) {
		return (
			Array.isArray(whole) &&
			whole.length === part.length &&
			part.every((value, index) => covers(whole[index], value))
		);
	}
	if (part && typeof part === 'object') {
		return (
			!!whole &&
			typeof whole === 'object' &&
			Object.entries(part).every(([key, value]) => covers((whole as Data)[key], value))
		);
	}
	return whole === part;
}

/**
 * Kinds whose node `migrate()` cannot make from the card the editor reads (a record shown as a
 * link card, an embed without a provider, a group or list without a card): the editor edits
 * their node fields directly.
 */
const ORACLE_SKIP = new Set([
	'recordLink',
	'embedLink',
	'germ',
	'draw',
	'list',
	'group',
	'document'
]);

function children(doc: EditorDoc): Map<string, string> {
	const out = new Map<string, string>();
	for (const page of doc.pages) {
		for (const section of sectionsOf(page.value)) {
			for (const node of [section, ...((section as AnyNode).children ?? [])]) {
				out.set(`${page.key}/${node.id}`, json(node));
			}
		}
	}
	return out;
}

const sites = existsSync(`${SNAPSHOT}/repos`) ? listRepos() : [];

describe.skipIf(!sites.length)('the editor over the card-usage snapshot', () => {
	it('opens, edits and commits every card of every site', () => {
		const report = {
			sites: 0,
			cards: 0,
			byLevel: { content: 0, look: 0, cell: 0 } as Record<string, number>,
			byKind: {} as Record<string, { cards: number; edited: number; unchanged: number }>,
			unchangedOnOpen: 0,
			failures: [] as string[],
			oracle: [] as string[]
		};
		for (const did of sites) {
			const result = migrate(readRepo(did));
			if (!result) continue;
			report.sites++;
			const fresh = () => docFromMigration(did, result);

			// 1. No edits.
			const doc = fresh();
			const before = json([doc.pages.map((p) => p.value), doc.todo]);
			for (const page of doc.pages) {
				const cards = new PageCards(doc, page, ctx(did));
				const opened = cards.open();
				const { drafts } = cards.commit(opened);
				if (drafts.length) report.failures.push(`${did}: drafts on open ${json(drafts)}`);
				for (const card of opened) {
					report.cards++;
					report.byLevel[card.kind.level]++;
					const entry = (report.byKind[card.kind.kind] ??= { cards: 0, edited: 0, unchanged: 0 });
					entry.cards++;
				}
			}
			if (json([doc.pages.map((p) => p.value), doc.todo]) === before) report.unchangedOnOpen++;
			else report.failures.push(`${did}: records changed without edits`);

			// 2. One edit per card, each on its own copy of the site.
			for (const [index, page] of fresh().pages.entries()) {
				const count = new PageCards(fresh(), page, ctx(did)).open().length;
				for (let n = 0; n < count; n++) {
					const copy = fresh();
					const cards = new PageCards(copy, copy.pages[index], ctx(did));
					const opened = cards.open();
					const card = opened[n];
					const edit = EDITS[card.kind.kind];
					if (card.kind.level === 'cell' || !edit) continue;
					const others = children(copy);
					const key = `${copy.pages[index].key}/${card.id}`;
					const nodeBefore = others.get(key);
					others.delete(key);
					const edited = card.settings();
					edit(card.cardData);
					const settingsChanged = card.settings() !== edited;
					const { drafts } = cards.commit(opened);
					const contentAfter = json(card.node);
					card.color = card.color === 'rose' ? 'sky' : 'rose';
					cards.commit(opened);
					// The oracle: `migrate()`'s own mapping of the edited card gives the same node fields.
					if (card.kind.parts && settingsChanged) {
						const oracle = cardNode(
							{ ...card.toJSON(), cardType: card.cardType },
							{ did, page: copy.pages[index].key }
						).node as unknown as Data | null;
						const node = JSON.parse(contentAfter) as Data;
						// A text node stored without a format (plain) keeps it: an edit changes the text only.
						const stored = JSON.parse(nodeBefore!) as Data;
						if (oracle?.content && !(stored.content as Data).format)
							delete (oracle.content as Data).format;
						for (const field of [
							'content',
							'presentation',
							'inputs',
							'generatedChildren',
							'label'
						]) {
							if (
								oracle &&
								!covers(node[field], oracle[field]) &&
								!ORACLE_SKIP.has(card.kind.kind)
							) {
								report.oracle.push(
									`${did} ${card.id} ${card.kind.kind} ${field}: ${json(node[field])?.slice(0, 200)} != ${json(oracle[field])?.slice(0, 200)}`
								);
							}
						}
					}
					const after = children(copy);
					const nodeAfter = after.get(key);
					after.delete(key);
					const entry = report.byKind[card.kind.kind];
					if (drafts.length) {
						report.failures.push(`${did} ${card.id} ${card.kind.kind}: ${json(drafts)}`);
						continue;
					}
					// Only this node (and the grid holding it) may differ.
					for (const [id, value] of after) {
						if (others.get(id) !== value && !value.includes(`"id":"${card.id}"`)) {
							report.failures.push(`${did} ${card.id} ${card.kind.kind}: changed ${id}`);
						}
					}
					const issues = copy.pages.flatMap((p) => validateRecord(p.value));
					if (issues.length) {
						report.failures.push(
							`${did} ${card.id} ${card.kind.kind}: invalid ${json(issues).slice(0, 300)}`
						);
					}
					if (contentAfter === nodeBefore) entry.unchanged++;
					else entry.edited++;
					if (nodeAfter === contentAfter)
						report.failures.push(`${did} ${card.id}: colour not written`);
				}
			}

			// 3. A move writes the placement only.
			const moved = fresh();
			const page = moved.pages[0];
			const cards = new PageCards(moved, page, ctx(did));
			const opened = cards.open();
			if (opened.length) {
				const card = opened[0] as NodeCard;
				const node = json({ ...card.node, placement: undefined });
				card.y += 1;
				card.mobileX = 0;
				cards.commit(opened);
				if (json({ ...card.node, placement: undefined }) !== node) {
					report.failures.push(`${did}: a move changed more than the placement`);
				}
				expect((card.node!.placement as Data).wide).toMatchObject({ y: card.y });
			}
		}
		if (process.env.ROUNDTRIP_REPORT) {
			writeFileSync(process.env.ROUNDTRIP_REPORT, JSON.stringify(report, null, '\t'));
		}
		expect(report.failures.slice(0, 20)).toEqual([]);
		expect(report.oracle.slice(0, 20)).toEqual([]);
		expect(report.unchangedOnOpen).toBe(report.sites);
		// Every card kind that has settings is changed by its edit.
		const notEdited = Object.entries(report.byKind)
			.filter(([kind, entry]) => EDITS[kind] && entry.edited === 0 && kind !== 'fallback')
			.map(([kind]) => kind);
		expect(notEdited).toEqual([]);
	}, 1_800_000);
});
