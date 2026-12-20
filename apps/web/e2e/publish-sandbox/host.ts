import type { PageHost } from '@atmo-dev/kit/page';
import type { BlentoHostOptions } from '#lib/page-editor/host.ts';
import { registry } from '#lib/page-editor/registry.ts';
import { idbDrafts } from '#lib/page-editor/drafts.ts';
import { compressImage } from '#lib/atproto/image-helper.ts';
import { did, handle, signedIn } from './session.ts';
import { imageUrl, repo, snapshot } from './repo.ts';

export const resolveHandleTask = async (value: string) => (value === handle ? did : null);

export function blentoHost(options: BlentoHostOptions): PageHost {
	const owner = options.viewer?.did === did && options.write && signedIn();
	const host = repo.host({
		viewer: owner ? { did, handle } : null,
		canWrite: () => owner,
		cards: registry,
		...(options.legacy ? { legacy: { migrate: options.legacy } } : {}),
		drafts: idbDrafts(options.icons, options.onDraftConflict, options.blankSite),
		images: {
			blobUrl: (_, blob) => imageUrl(blob.ref.$link) ?? '',
			async prepare(image) {
				const { blob, aspectRatio } = await compressImage(image);
				return { bytes: blob, aspectRatio };
			}
		}
	});
	const io = host.repo;
	if (!owner) host.repo = { getRecord: io.getRecord, listRecords: io.listRecords };
	else
		host.repo = {
			...io,
			async putRecord(input) {
				if (sessionStorage.getItem('sandbox:refuse-write') === input.collection) {
					sessionStorage.removeItem('sandbox:refuse-write');
					throw Error('Local write refused');
				}
				const result = await io.putRecord!(input);
				await snapshot(true);
				return result;
			},
			async deleteRecord(input) {
				await io.deleteRecord!(input);
				await snapshot(true);
			}
		};
	return host;
}
