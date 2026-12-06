/** Serves the package folder so `reader/` can fetch `fixtures/`. `pnpm reader`, then open /reader/. */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const types: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.png': 'image/png'
};

export function serve(port: number): Promise<Server> {
	const server = createServer((request, response) => {
		let path = normalize(decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname));
		if (path.endsWith('/')) path += 'index.html';
		const file = join(root, path);
		if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
			response.writeHead(404).end('Not found');
			return;
		}
		response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
		createReadStream(file).pipe(response);
	});
	return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const port = Number(process.env.PORT ?? 4173);
	await serve(port);
	console.log(`page.atmo reader: http://127.0.0.1:${port}/reader/`);
}
