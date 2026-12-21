// Build-time substitutes, never imported by the app. No OAuth or remote commands here.
import { parseResourceUri } from '@atcute/lexicons';
import { imageUrl, repo } from './repo.ts';
import Og from './og.worker.ts?worker';
import { readShare } from '#lib/og/read.ts';
import { rowCards } from '#lib/page/miniature-rows.ts';
import starters from '#lib/og/starter-images.json';
import { did, handle, signedIn } from './session.ts';

export const user = signedIn()
	? { did, profile: { did, handle }, isLoggedIn: true }
	: { isLoggedIn: false };
export const atProtoLoginModalState = {
	show: (revision?: string) =>
		dispatchEvent(new CustomEvent('sandbox-sign-in', { detail: revision }))
};
export function parseUri(uri: string) {
	try {
		return parseResourceUri(uri);
	} catch {
		return;
	}
}
export const getCDNImageBlobUrl = ({ blob }: { blob?: { ref?: { $link?: string } } }) =>
	imageUrl(blob?.ref?.$link);
export const getHandleOrDid = () => handle;
export const myGalleries = async () => [];
export const editorViews = async () => ({ available: false });
export const previewPage = async () => undefined;
export async function previewShareCards(input: {
	did: string;
	site: unknown;
	page: unknown;
	single: boolean;
}) {
	if (!signedIn() || input.did !== did) throw Error('Wrong sandbox account');
	const source = { site: input.site, page: input.page, handle };
	if (input.single)
		document.documentElement.dataset.previewSite = String(
			(input.site as { name?: string }).name || ''
		);
	const content = readShare(source);
	const blobs = new Map<string, Uint8Array>();
	// Link photos, player sleeves and map snapshots need not be in the general photo list.
	const cards =
		content.media?.cards ??
		content.grid?.cells.map(({ card }) => card) ??
		(content.rows ? rowCards(content.rows) : []);
	const art = cards.map((card) => ('image' in card ? card.image : undefined));
	for (const image of [content.avatar, ...content.photos, ...art]) {
		if (!image || blobs.has(image.cid)) continue;
		const file = repo.blobs.get(image.cid);
		if (file) blobs.set(image.cid, file.bytes);
		else if (input.single && Object.hasOwn(starters, image.cid)) {
			const media = await fetch(starters[image.cid as keyof typeof starters]);
			blobs.set(image.cid, new Uint8Array(await media.arrayBuffer()));
		}
	}
	const worker = new Og();
	return new Promise((resolve, reject) => {
		const timeout = setTimeout(() => reject(Error('Local OG timeout')), 15000);
		worker.onmessage = ({ data }) => {
			clearTimeout(timeout);
			if (data) resolve(data);
			else reject(Error('Local render failed'));
		};
		worker.onerror = (event) => {
			clearTimeout(timeout);
			reject(Error(event.message));
		};
		worker.postMessage({ source, blobs, single: input.single });
	}).finally(() => worker.terminate());
}
export const searchActorsTypeahead = async () => [];
async function unavailable(): Promise<never> {
	throw Error('Unavailable in the publishing sandbox');
}
export {
	unavailable as uploadBlob,
	unavailable as resolveHandle,
	unavailable as getRecord,
	unavailable as getAuthorFeed,
	unavailable as getClient,
	unavailable as prepareSiteDeletion,
	unavailable as deleteSite,
	unavailable as reuseBlento,
	unavailable as listRecords,
	unavailable as putRecord,
	unavailable as fetchNpmxLeaderboard,
	unavailable as fetchLastFM,
	unavailable as topArtists,
	unavailable as topAlbums,
	unavailable as fetchListenBrainzTopSongs,
	unavailable as fetchSkyboardBoard,
	unavailable as fetchRoomyRoom,
	unavailable as createPost,
	unavailable as getVideoUploadToken,
	unavailable as getBlobURL,
	unavailable as getBlentoOrBskyProfile,
	unavailable as getDetailedProfile
};
