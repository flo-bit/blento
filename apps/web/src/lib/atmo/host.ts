/**
 * True when this request is for a host that serves one site at `/` (a custom domain; free
 * subdomains once they exist). On the canonical host, sites live under `/p/<handle>`.
 */
export function servesSiteAtRoot(request: Request): boolean {
	return !!request.headers.get('X-Custom-Domain');
}
