// Summaries of Content-Security-Policy violation reports for the Worker logs. Browsers send these
// unauthenticated, so everything is bounded: body size, fields, and how many lines an isolate logs.

const MAX_BODY = 16 * 1024;
const MAX_REPORTS = 10;
const WINDOW_MS = 60_000;
const MAX_LINES_PER_WINDOW = 50;

export type CspViolation = {
	directive: string;
	blocked: string;
	page: string;
	source?: string;
};

/** Origin (or keyword like `inline`/`eval`) only: never paths, queries or report samples. */
function origin(value: unknown): string {
	if (typeof value !== 'string' || !value) return '';
	try {
		const url = new URL(value);
		return /^https?:$/.test(url.protocol) ? url.origin : url.protocol;
	} catch {
		return value.slice(0, 20).replace(/[^\w-]/g, '');
	}
}

function pagePath(value: unknown): string {
	if (typeof value !== 'string') return '';
	try {
		const url = new URL(value);
		return (url.host + url.pathname).slice(0, 200);
	} catch {
		return '';
	}
}

function field(value: unknown): string {
	return typeof value === 'string' ? value.slice(0, 40).replace(/[^\w-]/g, '') : '';
}

/** Accepts `application/csp-report` (report-uri) and `application/reports+json` (Reporting API). */
export function parseCspReports(body: unknown): CspViolation[] {
	const items = Array.isArray(body) ? body : [body];
	const out: CspViolation[] = [];
	for (const item of items.slice(0, MAX_REPORTS)) {
		if (!item || typeof item !== 'object') continue;
		const legacy = (item as Record<string, unknown>)['csp-report'];
		const modern = (item as Record<string, unknown>).body;
		const r = (legacy ?? modern) as Record<string, unknown> | undefined;
		if (!r || typeof r !== 'object') continue;
		const directive = field(
			r['effective-directive'] ??
				r.effectiveDirective ??
				r['violated-directive'] ??
				r.violatedDirective
		);
		if (!directive) continue;
		const source = origin(r['source-file'] ?? r.sourceFile);
		out.push({
			directive,
			blocked: origin(r['blocked-uri'] ?? r.blockedURL) || 'inline',
			page: pagePath(r['document-uri'] ?? r.documentURL ?? (item as { url?: unknown }).url),
			...(source ? { source } : {})
		});
	}
	return out;
}

/** Reads at most MAX_BODY bytes; `undefined` if the body is larger or not JSON. */
export async function readReportBody(request: Request): Promise<unknown> {
	if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return;
	const reader = request.body?.getReader();
	if (!reader) return;
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > MAX_BODY) {
			await reader.cancel();
			return;
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	try {
		return JSON.parse(new TextDecoder().decode(bytes));
	} catch {
		return;
	}
}

/** Per-isolate limit, with repeats of the same violation logged once per window. */
export class ReportLimiter {
	#windowStart = 0;
	#count = 0;
	#seen = new Set<string>();

	constructor(private now: () => number = Date.now) {}

	allow(key: string): boolean {
		const now = this.now();
		if (now - this.#windowStart >= WINDOW_MS) {
			this.#windowStart = now;
			this.#count = 0;
			this.#seen.clear();
		}
		if (this.#seen.has(key) || this.#count >= MAX_LINES_PER_WINDOW) return false;
		this.#seen.add(key);
		this.#count++;
		return true;
	}
}
