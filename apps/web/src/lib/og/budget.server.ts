/**
 * The render budget for share cards, in Kit's `og-render` tables (`ogSchema`): a daily and a
 * per-cycle attempt count for the whole app, and a lease per image so two isolates never draw
 * the same card at once. Kit's own `claim` is not exported, so this is the same policy, app-side.
 * Attempts count, failed ones too.
 */
import type { D1Database } from '@cloudflare/workers-types';
import { ogSchema } from '@atmo-dev/kit/og-render';

export const APP = 'atmo-page-cards';
/** Draws a day, all sites together. Cache hits are free. */
export const DAILY = 400;
/** The last daily slots are kept for link previews (social clients). */
export const SOCIAL_RESERVE = 100;
const LEASE_MS = 120_000;

const ready = new WeakSet<D1Database>();
async function ensure(db: D1Database) {
	if (ready.has(db)) return;
	await db.batch(ogSchema.map((sql) => db.prepare(sql)));
	ready.add(db);
}

/** A release function when this request may draw `key`, else null. */
export async function claim(
	db: D1Database,
	key: string,
	social: boolean,
	now = Date.now()
): Promise<(() => Promise<unknown>) | null> {
	await ensure(db);
	const allowance = social ? DAILY : DAILY - SOCIAL_RESERVE;
	const day = new Date(now).toISOString().slice(0, 10);
	const cycle = day.slice(0, 7);
	const token = crypto.randomUUID();
	const result = await db.batch([
		db
			.prepare(
				`INSERT INTO kit_og_budget (app, day, cycle, daily_attempts, cycle_attempts, token)
			SELECT ?, ?, ?, 1, 1, ? WHERE NOT EXISTS (
				SELECT 1 FROM kit_og_leases WHERE app = ? AND image_key = ? AND expires_at > ?
			)
			ON CONFLICT(app) DO UPDATE SET
				day = excluded.day, cycle = excluded.cycle, token = excluded.token,
				daily_attempts = CASE WHEN day < excluded.day THEN 1 ELSE daily_attempts + 1 END,
				cycle_attempts = CASE WHEN cycle < excluded.cycle THEN 1 ELSE cycle_attempts + 1 END
			WHERE day <= excluded.day AND (day < excluded.day OR daily_attempts < ?)`
			)
			.bind(APP, day, cycle, token, APP, key, now, allowance),
		db
			.prepare(
				`INSERT OR REPLACE INTO kit_og_leases (app, image_key, token, expires_at)
			SELECT app, ?, token, ? FROM kit_og_budget WHERE app = ? AND token = ?`
			)
			.bind(key, now + LEASE_MS, APP, token),
		db
			.prepare(
				`DELETE FROM kit_og_leases WHERE app = ? AND expires_at <= ?
			AND EXISTS (SELECT 1 FROM kit_og_budget WHERE app = ? AND token = ?)`
			)
			.bind(APP, now, APP, token)
	]);
	if (result[0].meta.changes !== 1 || result[1].meta.changes !== 1) return null;
	return () =>
		db
			.prepare('DELETE FROM kit_og_leases WHERE app = ? AND image_key = ? AND token = ?')
			.bind(APP, key, token)
			.run();
}

/** Best effort, not authentication: who may cause a draw on a miss. */
export function clientKind(request: Request): 'bulk' | 'social' | 'regular' {
	const category = (request as Request & { cf?: { verifiedBotCategory?: string } }).cf
		?.verifiedBotCategory;
	if (category && /^(AI Crawler|AI Assistant|Search Engine Crawler|Archiver)$/i.test(category))
		return 'bulk';
	const ua = request.headers.get('user-agent') ?? '';
	if (
		/\b(?:Twitterbot|facebookexternalhit|Facebot|LinkedInBot|Slackbot|Discordbot|TelegramBot|WhatsApp|SkypeUriPreview|Bluesky|Cardyb|Mastodon|Pleroma|Akkoma|Misskey|GoToSocial|Iframely|Embedly|iMessage)\b/i.test(
			ua
		)
	)
		return 'social';
	return /bot\b|crawl|spider|scrapy|GoogleOther|BingPreview|ChatGPT-User|Claude-User|Perplexity-User|python-requests|python-urllib/i.test(
		ua
	)
		? 'bulk'
		: 'regular';
}
