import { parseArgs } from 'node:util';
import { resolve } from 'node:path';

// One origin for the server, compiled client guards and both browser checks.
if (process.env.PUBLIC_ATMO_WRITE !== undefined && process.env.PUBLIC_ATMO_WRITE !== '0')
	throw Error('The publishing playground requires PUBLIC_ATMO_WRITE=0.');
export const simulation =
	process.argv[1] === resolve(import.meta.dirname, 'simulation/serve.mjs') ||
	(process.argv[1] === resolve(import.meta.dirname, 'build.mjs') && process.env.SIMULATION === '1');
const { values } = parseArgs({
	options: {
		port: {
			type: 'string',
			default:
				simulation || process.argv[1] === resolve(import.meta.dirname, 'simulation/check.mjs')
					? '5676'
					: '5675'
		}
	}
});
export const port = Number(values.port);
if (!/^[1-9]\d{3,4}$/.test(values.port) || port < 1024 || port > 65535)
	throw Error('Choose a free loopback port between 1024 and 65535.');
export const host = `127.0.0.1:${port}`;
export const origin = `http://${host}`;
export const root = resolve(
	import.meta.dirname,
	'../../node_modules/.cache/publish-sandbox',
	String(port)
);
