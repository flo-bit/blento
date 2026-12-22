// Serve only this fixture's built assets. No proxy, app routes, cookie handling or write endpoints.
import { createServer } from 'node:http';
import { readdirSync, createReadStream } from 'node:fs';
import { extname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { host, origin, port, root } from './options.mjs';
import { isPage } from './paths.mjs';

/** @param {import('node:http').RequestListener} [snapshot] */
export function serve(snapshot) {
	const files = new Set();
	/** @type {Record<string, string>} */
	const types = {
		'.html': 'text/html; charset=utf-8',
		'.js': 'text/javascript',
		'.css': 'text/css',
		'.webp': 'image/webp',
		'.svg': 'image/svg+xml',
		'.png': 'image/png',
		'.woff2': 'font/woff2'
	};
	const csp = [
		"default-src 'none'",
		"base-uri 'none'",
		"frame-ancestors 'none'",
		"form-action 'none'",
		"script-src 'self'",
		// Kit's local confetti worker inherits the page's network restrictions.
		"worker-src 'self' blob:",
		"style-src 'self' 'unsafe-inline'",
		"font-src 'self' data:",
		"img-src 'self' blob: data:",
		"media-src 'self' blob: data:",
		`connect-src blob: data: http://${host}/home/`
	].join('; ');
	const server = createServer((req, res) => {
		if (
			snapshot &&
			(req.headers.host !== host ||
				(req.headers.origin && req.headers.origin !== origin) ||
				(req.headers['sec-fetch-site'] &&
					!['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) ||
				req.headers['service-worker'])
		)
			return res.writeHead(403).end();
		if (snapshot && req.url === '/snapshot') return snapshot(req, res);
		if (
			!req.url ||
			req.headers.host !== host ||
			req.method !== 'GET' ||
			req.headers['sec-fetch-dest'] === 'serviceworker'
		)
			return res.writeHead(403).end();
		const path = req.url.split('?')[0];
		const frame =
			snapshot &&
			/^\/frame\/did:(?:plc:[a-z2-7]{24}|web:[a-z0-9.-]{1,253})\/[a-f0-9-]{36}\/(edit|view(\/.*)?)$/.test(
				path
			);
		const file = (snapshot ? path === '/' || frame : isPage(path)) ? 'index.html' : path.slice(1);
		const policy = snapshot
			? csp
					.replace(
						'connect-src blob: data: http://' + host + '/home/',
						frame ? 'connect-src blob: data:' : `frame-src 'self'; connect-src ${origin}/snapshot`
					)
					.replace(
						"frame-ancestors 'none'",
						frame ? "frame-ancestors 'self'" : "frame-ancestors 'none'"
					)
			: csp;
		const type = types[extname(file)];
		if (!type || !files.has(file)) return res.writeHead(404).end();
		res.writeHead(200, {
			'content-type': type,
			// Only the self-contained worker may compile its bundled WASM. No scripts,
			// imports, fetches or other connections in that worker. Unchanged page CSP.
			'content-security-policy':
				req.headers['sec-fetch-dest'] === 'worker' && /^assets\/og\.worker-[\w-]+\.js$/.test(file)
					? "default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'"
					: policy,
			'x-content-type-options': 'nosniff',
			'x-dns-prefetch-control': 'off',
			'referrer-policy': 'no-referrer',
			'cache-control': 'no-store',
			'permissions-policy': 'web-share=(), geolocation=(), camera=(), microphone=()'
		});
		createReadStream(join(root, file)).pipe(res);
	});
	server.on('error', (error) => {
		if (error.code !== 'EADDRINUSE') throw error;
		console.error(`${origin} is already in use. Choose a free port with --port <number>.`);
		process.exitCode = 1;
	});
	server.listen(port, '127.0.0.1', () => {
		// Reserve this exact port before replacing any assets. Build in a separate process
		// with no inherited public settings, tokens, OAuth credentials or Vite overrides.
		execFileSync('node', [join(import.meta.dirname, 'build.mjs'), '--port', String(port)], {
			cwd: join(import.meta.dirname, '../..'),
			env: { PATH: process.env.PATH, PUBLIC_ATMO_WRITE: '0', SIMULATION: snapshot ? '1' : '0' },
			stdio: 'inherit'
		});
		for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
			if (/^(?:index\.html$|atmo\/favicon\.svg$|assets\/|home\/)/.test(file)) files.add(file);
		}
		console.log(
			snapshot
				? `Local account simulation: ${origin}/`
				: `Local publishing playground: ${origin}/?layout=gallery`
		);
	});
}
