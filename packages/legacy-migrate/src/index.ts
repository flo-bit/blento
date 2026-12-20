/**
 * `@blento/legacy-migrate`: Blento's legacy `app.blento.*` records to `page.atmo` records. The
 * format itself (types, validation, builders) is `@atmo-dev/kit/page`.
 */
export {
	migrate,
	migrateForDraft,
	pageKey,
	cardMappers,
	cardNode,
	isPlaceholderTile,
	TILES,
	CONTRIBUTORS_PAGE,
	MAX_CONTRIBUTORS,
	giphyPage
} from './migrate.ts';
export type { LegacyRecord, LegacyRepo, Migration, Todo, Note, EditorCard } from './migrate.ts';
export { blobCid, drawingBlob } from './drawing.ts';
