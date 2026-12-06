import type { HomeData } from '#lib/home/server.ts';
import type { WebsiteData } from '#lib/types.ts';

// The homepage ships without the card registry. A person's page at `/` (custom domain,
// self-hosted) loads the same view as `/<actor>`, as a separate chunk.
export async function load({ data }) {
	if ('home' in data) return { home: data as HomeData };
	const { default: Website } = await import('#lib/website/view/Website.svelte');
	return { ...(data as WebsiteData), Website };
}
