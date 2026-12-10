/**
 * The write-step tasks (docs/phase-2.md, "Write step"): what `migrate()` and the editor leave in
 * `todo` is done for real here, one task at a time, on the document that is about to be written.
 *
 * Every task is idempotent: it changes the node in memory, and what it uploads has the same CID
 * when it is uploaded again. A task that is done leaves `todo`, so a save that failed later only
 * repeats what is still open; after a reload, `migrate()` lists the same tasks again and they give
 * the same result.
 *
 * Two kinds of failure:
 * - The source is not usable (an image that cannot be fetched, a handle that does not exist, a
 *   video over the blob limit): the node keeps its link or fallback, as the plan says, and the
 *   save goes on. Reported in `skipped`.
 * - Something the page cannot do without failed (the PDS is unreachable, a drawing or a re-typed
 *   image could not be uploaded): the task throws, nothing is written, and the save can be
 *   repeated.
 */
import type { Todo } from '@blento/legacy-migrate';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import { sectionsOf, type EditorDoc, type PageDoc } from '../editor/tree.ts';
import { isSafeSvg } from '@atmo-dev/kit/page';

type Data = Record<string, unknown>;

export interface BlobRef {
	$type: 'blob';
	ref: { $link: string };
	mimeType: string;
	size: number;
}

export interface Bytes {
	bytes: Uint8Array;
	mimeType: string;
}

/** Why a blob of the owner's repository could not be copied; anything else throws. */
/** `failed`: the server could not do the copy (a video only; see `copyRefusalFor`). */
export type CopyRefusal = 'missing' | 'unsupported' | 'unsafe' | 'tooLarge' | 'rejected' | 'failed';

/**
 * What a `copyOwnBlob` call that threw means. A video is buffered in the Worker, and one that
 * makes the Worker fail does so on every repeat, so a server failure (any 5xx) keeps the link
 * instead of stopping the save for good. Null: the error stands (an image, signed out, offline).
 */
export function copyRefusalFor(err: unknown, as: 'image' | 'video'): CopyRefusal | null {
	const status = (err as { status?: unknown } | undefined)?.status;
	return as === 'video' && typeof status === 'number' && status >= 500 ? 'failed' : null;
}

/** Everything the write step does outside its own memory. */
export interface WriteIO {
	/** The DID a handle resolves to; null when it resolves to nothing. Throws when unknown. */
	resolveHandle(handle: string): Promise<string | null>;
	/**
	 * An external image through the SSRF-guarded image proxy (`/api/image-proxy`: public hosts
	 * only, no redirects, raster types only, 10 MB). Null when the proxy refuses or cannot get it.
	 */
	fetchImage(url: string): Promise<Bytes | null>;
	/** Shrinks a raster image for storage and measures it. SVG and anything unreadable: as is. */
	prepareImage(image: Bytes): Promise<Bytes & { aspectRatio?: { width: number; height: number } }>;
	uploadBlob(image: Bytes): Promise<BlobRef>;
	/**
	 * Uploads a blob of the signed-in account's own repository again (server side, the bytes never
	 * pass through the browser). `image`: under an image type and a new CID (see `reuploadBlob`);
	 * `video`: as it is.
	 */
	copyOwnBlob(cid: string, as: 'image' | 'video'): Promise<BlobRef | { refused: CopyRefusal }>;
}

export interface Skipped {
	task: Todo;
	reason: string;
}

const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const MAX_IMAGE = 10_000_000;

function findNode(nodes: AnyNode[], id: string): AnyNode | undefined {
	for (const node of nodes) {
		if (node.id === id) return node;
		const found = Array.isArray(node.children) ? findNode(node.children, id) : undefined;
		if (found) return found;
	}
	return undefined;
}

function getAt(root: Data, path: string): unknown {
	return path.split('.').reduce<unknown>((value, key) => obj(value)[key], root);
}

function setAt(root: Data, path: string, value: unknown): void {
	const keys = path.split('.');
	const last = keys.pop()!;
	const parent = keys.reduce<Data>((at, key) => {
		if (!at[key] || typeof at[key] !== 'object') at[key] = {};
		return at[key] as Data;
	}, root);
	if (value === undefined) delete parent[last];
	else parent[last] = value;
}

const compact = <T extends Data>(value: T): T => {
	for (const key of Object.keys(value)) if (value[key] === undefined) delete value[key];
	return value;
};

/** A `data:image/…` URL as bytes, or null when it is not one the format accepts. */
export function decodeDataImage(url: string): Bytes | null {
	const match = /^data:(image\/(?:png|jpeg|gif|webp|svg\+xml))((?:;[^,]*)?),(.*)$/is.exec(url);
	if (!match) return null;
	const mimeType = match[1].toLowerCase();
	try {
		let bytes: Uint8Array;
		if (/;base64$/i.test(match[2])) {
			const binary = atob(match[3].replace(/\s/g, ''));
			bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
		} else {
			bytes = new TextEncoder().encode(decodeURIComponent(match[3]));
		}
		return bytes.length > 0 && bytes.length <= MAX_IMAGE ? { bytes, mimeType } : null;
	} catch {
		return null;
	}
}

/** The node falls back to its plain form: the link or text it already is, without the image. */
function withoutImage(node: AnyNode): void {
	if (obj(node.presentation).$type === 'page.atmo.presentation#image') delete node.presentation;
}

/** The node falls back to its `fallback`: a link when it has one, else text. */
function toFallback(node: AnyNode): void {
	const fallback = obj(node.fallback);
	const title =
		(typeof fallback.title === 'string' && fallback.title) ||
		(typeof node.label === 'string' && node.label) ||
		'Unavailable';
	for (const key of [
		'inputs',
		'generatedChildren',
		'children',
		'layout',
		'preset',
		'presentation'
	]) {
		delete node[key];
	}
	node.kind = 'leaf';
	if (typeof fallback.uri === 'string') {
		node.content = { $type: 'page.atmo.content#link', uri: fallback.uri, title };
		delete node.fallback;
	} else {
		node.content = { $type: 'page.atmo.content#text', text: title };
	}
}

type Task<K extends Todo['kind']> = Extract<Todo, { kind: K }>;
type Outcome = void | string;

const tasks: {
	[K in Todo['kind']]: (task: Task<K>, node: AnyNode, io: WriteIO, did: string) => Promise<Outcome>;
} = {
	async resolveHandle(task, node, io) {
		const match = /^at:\/\/([^/]+)(\/.*)?$/.exec(task.uri);
		const current = getAt(node, task.field);
		// Already a DID (an earlier run), or the field holds something else by now.
		if (!match || current !== task.uri) return;
		const did = match[1].startsWith('did:') ? match[1] : await io.resolveHandle(match[1]);
		if (!did || !/^did:[a-z]+:[A-Za-z0-9._:%-]+$/.test(did)) {
			toFallback(node);
			return `the handle ${match[1]} does not resolve`;
		}
		setAt(node, task.field, `at://${did}${match[2] ?? ''}`);
	},

	async uploadImage(task, node, io, did) {
		if (obj(getAt(node, task.field)).image) return;
		const data = /^data:/i.test(task.url);
		const source = data ? decodeDataImage(task.url) : await io.fetchImage(task.url);
		const svg = source?.mimeType === 'image/svg+xml';
		if (
			!source ||
			!source.mimeType.startsWith('image/') ||
			source.bytes.length > MAX_IMAGE ||
			(svg && !isSafeSvg(new TextDecoder().decode(source.bytes)))
		) {
			if (task.field === 'content.image') withoutImage(node);
			return 'the image could not be fetched';
		}
		const prepared = svg ? source : await io.prepareImage(source);
		const blob = await io.uploadBlob(prepared);
		const image = compact({
			image: blob,
			alt: task.alt,
			aspectRatio: task.field === 'content.image' ? obj(prepared).aspectRatio : undefined
		});
		const content = obj(node.content);
		// An image that had no link of its own (it pointed at itself, or at the stand-in profile
		// link of media picked from a post) is a plain image once it is stored.
		const own = content.uri === task.url || content.uri === `https://bsky.app/profile/${did}`;
		if (task.field === 'content.image' && own && !content.title) {
			node.content = { $type: 'page.atmo.content#image', ...image };
			withoutImage(node);
		} else {
			setAt(node, task.field, image);
		}
	},

	async reuploadBlob(task, node, io) {
		const result = await io.copyOwnBlob(task.cid, 'image');
		if ('refused' in result) {
			if (task.field === 'content.image') withoutImage(node);
			return `the stored file is not a usable image (${result.refused})`;
		}
		const image = compact({ image: result, alt: task.alt, aspectRatio: task.aspectRatio });
		if (task.field === 'content') {
			node.content = { $type: 'page.atmo.content#image', ...image };
		} else {
			if (task.field === 'content.icon') delete (image as Data).aspectRatio;
			setAt(node, task.field, image);
		}
	},

	async reuploadIcon() {
		// Done on the site record, in `runTasks`.
	},

	async uploadDrawing(task, node, io) {
		if (!isSafeSvg(task.svg)) throw new WriteError('task', 'A drawing could not be read.');
		const blob = await io.uploadBlob({
			bytes: new TextEncoder().encode(task.svg),
			mimeType: 'image/svg+xml'
		});
		// The node already holds the reference `migrate()` computed; a PDS that answers with
		// another one is right about what it stored.
		const stored = obj(getAt(node, task.field));
		if (JSON.stringify(stored) !== JSON.stringify(blob)) setAt(node, task.field, blob);
	},

	async copyVideo(task, node, io, did) {
		// Only the owner's own videos are ever copied into their repository.
		if (task.did !== did) return "another account's video";
		const result = await io.copyOwnBlob(task.cid, 'video');
		if ('refused' in result) return `the video could not be copied (${result.refused})`;
		const link = obj(node.content);
		node.fallback ??= compact({
			title: (typeof link.title === 'string' && link.title) || 'Video on Bluesky',
			uri: typeof link.uri === 'string' ? link.uri : undefined
		});
		node.content = { $type: 'page.atmo.card#video', video: result };
		delete node.presentation;
	}
};

/** Every task in `doc.todo`, in the plan's order. Done tasks leave `todo`. */
export const TASK_ORDER: Todo['kind'][] = [
	'resolveHandle',
	'uploadImage',
	'reuploadBlob',
	'reuploadIcon',
	'uploadDrawing',
	'copyVideo'
];

export class WriteError extends Error {
	constructor(
		/** `invalid`: the records were refused; `conflict`: the repository changed meanwhile. */
		public kind: 'task' | 'invalid' | 'conflict' | 'write',
		message: string,
		public details: string[] = []
	) {
		super(message);
	}
}

/** The site icon, stored with a non-image type: uploaded again unless one was set meanwhile. */
async function reuploadIcon(
	task: Task<'reuploadIcon'>,
	doc: EditorDoc,
	io: WriteIO
): Promise<Outcome> {
	if (obj(doc.site.value.icon).image) return;
	const result = await io.copyOwnBlob(task.cid, 'image');
	if ('refused' in result) return `the site icon is not a usable image (${result.refused})`;
	doc.site.value.icon = { image: result };
}

export async function runTasks(
	doc: EditorDoc,
	io: WriteIO,
	onstep?: (kind: Todo['kind']) => void
): Promise<Skipped[]> {
	const skipped: Skipped[] = [];
	const pageOf = (key: string): PageDoc | undefined => doc.pages.find((page) => page.key === key);
	for (const kind of TASK_ORDER) {
		for (const task of doc.todo.filter((entry) => entry.kind === kind)) {
			if (task.kind === 'reuploadIcon') {
				onstep?.(kind);
				const reason = await reuploadIcon(task, doc, io);
				if (reason) skipped.push({ task, reason });
				doc.todo = doc.todo.filter((entry) => entry !== task);
				continue;
			}
			const page = pageOf(task.page);
			const node = page && findNode(sectionsOf(page.value), task.node);
			// A task for a node that is gone (removed in the editor) has nothing to do.
			if (node) {
				onstep?.(kind);
				const reason = await (
					tasks[kind] as (t: Todo, n: AnyNode, io: WriteIO, did: string) => Promise<Outcome>
				)(task, node, io, doc.did);
				if (reason) skipped.push({ task, reason });
			}
			doc.todo = doc.todo.filter((entry) => entry !== task);
		}
	}
	return skipped;
}
