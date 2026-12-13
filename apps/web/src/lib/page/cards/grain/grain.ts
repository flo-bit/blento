import { isDid, isHandle, isRecordKey } from '@atcute/lexicons/syntax';

export const galleryCollection = 'social.grain.gallery';

export function grainAddress(input: unknown) {
	if (typeof input !== 'string') return;
	const text = input.trim();
	const match =
		/^at:\/\/([^/]+)\/social\.grain\.gallery\/([^/]+)$/.exec(text) ??
		/^(?:https:\/\/)?grain\.social\/profile\/@?([^/?#]+)\/gallery\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(
			text
		);
	if (!match) return;
	const [, actor, key] = match;
	// Never turn the trial's synthetic identity into a self-reference during import.
	if (actor === 'did:example:atmo-guest' || !/^[\x21-\x7e]+$/.test(actor)) return;
	const repo = isDid(actor) ? actor : actor.toLowerCase();
	if ((!isDid(repo) && !isHandle(repo)) || !isRecordKey(key)) return;
	return {
		galleryUri: `at://${repo}/${galleryCollection}/${key}`,
		href: `https://grain.social/profile/${repo}/gallery/${key}`
	};
}

export type GrainAddress = NonNullable<ReturnType<typeof grainAddress>>;
export type GrainGallery = {
	title: string;
	photos: { src: string; alt: string; ratio: number }[];
	partial: boolean;
};
export function grainMessage(gallery?: GrainGallery, guest = false) {
	if (guest) return 'Sign in to preview this gallery.';
	if (!gallery) return 'Gallery unavailable';
	if (!gallery.photos.length)
		return gallery.partial ? 'No supported photos found' : 'No photos yet';
	return gallery.partial ? 'Showing some photos' : '';
}
