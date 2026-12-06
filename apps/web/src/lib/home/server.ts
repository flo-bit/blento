import { PUBLIC_IS_SELFHOSTED } from '$app/env/public';

/**
 * `/` is the product's homepage only on the hosted site itself. A custom domain's `/` is that
 * person's page, and a self-hosted instance shows its owner (`PUBLIC_HANDLE`).
 */
export function isHomepage({ request }: { request: Request }): boolean {
	return !request.headers.has('X-Custom-Domain') && !PUBLIC_IS_SELFHOSTED;
}
