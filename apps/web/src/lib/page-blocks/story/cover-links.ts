import { getContext, setContext } from 'svelte';

/** A visitor can follow a split photo to another page in the same site. */
type CoverLinks = (
	photoId: string
) => { href: string; title: string; open?: () => void } | undefined;
const key = Symbol('split cover links');
export const setCoverLinks = (lookup: CoverLinks) => setContext(key, lookup);
export const getCoverLinks = () => getContext<CoverLinks | undefined>(key);
