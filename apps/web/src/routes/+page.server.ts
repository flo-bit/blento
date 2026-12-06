import { isHomepage } from '#lib/home/server.ts';
import { loadActorPage, setPageCacheHeaders } from '#lib/website/data/page.server.ts';

// `/` is the homepage on the hosted site. On a custom domain or a self-hosted site it is the
// owner's page, loaded exactly as `/<actor>` is.
export async function load(event) {
	if (!isHomepage(event)) return loadActorPage({ ...event, params: {} });

	setPageCacheHeaders(event);
	return { home: true as const };
}
