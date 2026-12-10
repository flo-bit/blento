/**
 * The editor's preview of a list section: its entries as the page would show them, read with the
 * signed-in owner's sources. Only the three sources the list editor offers; nothing is written.
 */
import { error } from '@sveltejs/kit';
import { command, getRequestEvent } from '$app/server';
import type { Did } from '@atcute/lexicons';
import * as v from 'valibot';
import { getPlatform } from '#lib/server/platform.ts';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import { previewList as preview } from '../view.server.ts';
import { readList, setCount, setSource, setView } from './lists.ts';

export const previewList = command(
	v.object({
		source: v.picklist(['posts', 'blog', 'events']),
		count: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(50)),
		view: v.picklist(['list', 'card', 'compact']),
		publication: v.optional(v.pipe(v.string(), v.regex(/^at:\/\/did:[^/]+\/[^/]+\/[^/]+$/)))
	}),
	async ({ source, count, view, publication }) => {
		const { locals } = getRequestEvent();
		if (!locals.did) error(401, 'Not authenticated');
		// Built here from the choice, so no source other than these three is ever read.
		const node: AnyNode = { id: 'preview', kind: 'container' };
		setSource(node, source, { did: locals.did, publication });
		setCount(node, count);
		setView(node, view);
		if (readList(node).source !== source) error(400, 'Unknown source');
		return preview(locals.did as Did, node, getPlatform()).catch(() => ({ entries: [] }));
	}
);
