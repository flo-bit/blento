import type { D1Database } from '@cloudflare/workers-types';
import { Contrail } from '@atmo-dev/contrail';
import { createHandler, createServerClient } from '@atmo-dev/contrail/server';
import {
	CompositeDidDocumentResolver,
	PlcDidDocumentResolver,
	WebDidDocumentResolver
} from '@atcute/identity-resolver';
import { PLC_URL } from '#lib/atproto/settings.ts';
import { config } from '../contrail.config';

// On an isolated network (PUBLIC_PLC_URL, docs/Testing.md) the index resolves DIDs there too, so
// `notify` and its read-through find the network's PDS, and it never asks the public Slingshot
// about the network's accounts (that URL answers 404, and Contrail falls back to the PLC).
// Unset: Contrail's defaults.
const isolated = !!PLC_URL && new URL(PLC_URL).origin !== 'https://plc.directory';
export const contrail = new Contrail(
	isolated
		? {
				...config,
				networkOverrides: {
					slingshotUrl: new URL('/xrpc/com.bad-example.identity.resolveMiniDoc', PLC_URL).href,
					resolver: new CompositeDidDocumentResolver({
						methods: {
							plc: new PlcDidDocumentResolver({ apiUrl: PLC_URL }),
							web: new WebDidDocumentResolver()
						}
					})
				}
			}
		: config
);

let initialized = false;

export async function ensureInit(db: D1Database) {
	if (!initialized) {
		await contrail.init(db);
		initialized = true;
	}
}

const handle = createHandler(contrail);

/**
 * Server-side: fully typed @atcute/client that routes through contrail in-process.
 * No HTTP roundtrip — calls the handler directly with the per-request DB.
 */
export function getServerClient(db: D1Database) {
	return createServerClient(async (req) => {
		await ensureInit(db);
		return handle(req, db);
	});
}
