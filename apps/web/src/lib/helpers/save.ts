import type { Item, WebsiteData } from '../types';
import { CardDefinitionsByType } from '../cards';
import { deleteRecord, putRecord } from '#lib/atproto/index.ts';
import { getName, getDescription, getHideProfileSection } from './website';

export async function savePage(data: WebsiteData, currentItems: Item[], originalCards: Item[]) {
	const promises = [];

	// Run each card type's upload side effect (e.g. image blobs) before snapshotting content.
	const uploadedItems: Item[] = [];
	for (let item of currentItems) {
		item.updatedAt = new Date().toISOString();
		const cardDef = CardDefinitionsByType[item.cardType];
		if (cardDef?.upload) item = await cardDef.upload(item);
		uploadedItems.push(item);
	}

	// Card and section records (the legacy format). Sections are read-only in the editor, so this
	// only re-writes the existing ones (or the default grid on a new page).
	for (const section of data.sections) {
		section.updatedAt = new Date().toISOString();
		section.version = 1;
		const record = JSON.parse(JSON.stringify(section));
		const rkey = record.id;
		delete record.id;
		promises.push(putRecord({ collection: 'app.blento.section', rkey, record }));
	}
	for (const item of uploadedItems) {
		const parsedItem = JSON.parse(JSON.stringify(item));
		parsedItem.page = data.page;
		parsedItem.version = 2;
		promises.push(
			putRecord({ collection: 'app.blento.card', rkey: parsedItem.id, record: parsedItem })
		);
	}
	for (const originalItem of originalCards) {
		if (!currentItems.find((i) => i.id === originalItem.id)) {
			promises.push(deleteRecord({ collection: 'app.blento.card', rkey: originalItem.id }));
		}
	}

	if (
		data.publication?.preferences?.hideProfile !== undefined &&
		data.publication?.preferences?.hideProfileSection === undefined
	) {
		data.publication.preferences.hideProfileSection = data.publication?.preferences?.hideProfile;
	}

	// The page record holds the profile, theme and settings. site.standard.publication requires a
	// TID rkey, so blento.self cannot be written there (even when using legacy cards/sections).
	// Always write the page record on save to migrate older home pages as well.
	data.publication ??= {
		name: getName(data),
		description: getDescription(data),
		preferences: {
			hideProfileSection: getHideProfileSection(data)
		}
	};
	data.publication.url ||= 'https://blento.app/' + data.handle;

	const pagePut = putRecord({
		collection: 'app.blento.page',
		rkey: 'blento.self',
		record: data.publication
	});
	promises.push(pagePut);

	// Retire the legacy home record once its replacement is written. Only Blento's own
	// blento.self rkey: other apps keep their site.standard.publication records.
	promises.push(
		pagePut.then(() =>
			deleteRecord({ collection: 'site.standard.publication', rkey: 'blento.self' }).catch(() => {})
		)
	);

	// check if pronouns edited and save
	if (data.pronounsRecord?.value?.sets?.length) {
		const existing = data.pronounsRecord.value;
		const now = new Date().toISOString();
		const record: Record<string, unknown> = {
			$type: 'app.nearhorizon.actor.pronouns',
			sets: existing.sets,
			displayMode: existing.displayMode ?? 'all',
			createdAt: existing.createdAt ?? now
		};
		if (existing.createdAt) {
			record.updatedAt = now;
		}
		promises.push(
			putRecord({
				collection: 'app.nearhorizon.actor.pronouns',
				rkey: 'self',
				record
			})
		);
	}

	await Promise.all(promises);

	// Only the owner can request bounded regeneration. Anonymous scrapes never generate images.
	// Preserve the previous preview when the budget is exhausted or rendering is unavailable.
	fetch(`/${data.did}/og-new.png`, { method: 'POST' }).catch(() => {});
}
