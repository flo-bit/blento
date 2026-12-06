import { parseCspReports, readReportBody, ReportLimiter } from '#lib/helpers/csp-report.ts';

const limiter = new ReportLimiter();

/** Receives Content-Security-Policy-Report-Only violations and logs a short summary. */
export async function POST({ request }) {
	for (const report of parseCspReports(await readReportBody(request))) {
		const line = JSON.stringify(report);
		if (limiter.allow(line)) console.warn('csp-report', line);
	}
	return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
