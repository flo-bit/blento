import {
	getActivity,
	getRepos,
	parseTangledLink,
	readTangledLink,
	tangledUrl,
	type TangledActivityResult,
	type TangledLink,
	type TangledLinkData,
	type TangledReadOptions,
	type TangledRepo
} from '@atmo-dev/kit/tangled-data';

export type ProfileMode = 'repos' | 'activity';
type Profile = { kind: ProfileMode; actor: string; url: string };
export type TangledData =
	| { [K in keyof TangledLinkData]: { kind: K; value: TangledLinkData[K] } }[keyof TangledLinkData]
	| (Profile & { kind: 'repos'; value: TangledRepo[] })
	| (Profile & { kind: 'activity'; value: TangledActivityResult; asOf?: string });

/** Validate both paste and persisted input. Kit has no profile target, so validate the
 * single actor segment with its repo parser, including host and credential checks. */
export function parseCard(
	input: string,
	mode: ProfileMode = 'repos'
): TangledLink | Profile | null {
	const link = parseTangledLink(input);
	if (link) return { ...link, url: tangledUrl(link) };
	if (!URL.canParse(input)) return null;
	const url = new URL(input);
	if (!/^\/[^/]+\/?$/.test(url.pathname)) return null;
	url.pathname = url.pathname.replace(/\/?$/, '/repo');
	const probe = parseTangledLink(url.href);
	if (probe?.kind !== 'repo') return null;
	return {
		kind: mode === 'activity' ? 'activity' : 'repos',
		actor: probe.owner,
		url: tangledUrl(probe).slice(0, -'/repo'.length)
	};
}

/** Only call at the application's public read boundary with its budgeted fetch. A
 * blocked host or a failed read must fall back to the link, never retry permissively. */
export async function readCard(
	input: string,
	mode: ProfileMode,
	context: Pick<TangledReadOptions, 'signal' | 'timeout'> & {
		fetch: typeof fetch;
		allowedOrigins: readonly string[];
		/** UTC snapshot boundary for the daily view. Omit for monthly-only reads. */
		now?: () => Date;
	}
): Promise<TangledData | null> {
	const target = parseCard(input, mode);
	if (!target) return null;
	const options: TangledReadOptions = {
		fetch: (resource, init) => {
			const url = new URL(resource instanceof Request ? resource.url : resource);
			if (url.protocol !== 'https:' || !context.allowedOrigins.includes(url.origin))
				throw new Error('Tangled origin not allowed');
			return context.fetch(resource, { ...init, credentials: 'omit', redirect: 'manual' });
		},
		signal: context.signal,
		timeout: context.timeout,
		hosts: 'tangled'
	};
	switch (target.kind) {
		case 'repos': {
			// One bounded page. Private entries may leave fewer than the requested limit.
			const { repos } = await getRepos(target.actor, { limit: 12 }, options);
			return { ...target, kind: 'repos', value: repos };
		}
		case 'activity':
			return {
				...target,
				kind: 'activity',
				value: await getActivity(target.actor, { months: 12 }, options),
				// Store the read boundary with the payload, never advance cached days at render time.
				asOf: context.now?.().toISOString()
			};
		case 'repo': {
			const value = await readTangledLink<'repo'>(target, options);
			return value && { kind: 'repo', value };
		}
		case 'issue':
		case 'pull': {
			const value = await readTangledLink<'issue' | 'pull'>(target, options);
			return value && { kind: value.kind, value };
		}
		case 'commit': {
			const value = await readTangledLink<'commit'>(target, options);
			return value && { kind: 'commit', value };
		}
		case 'file': {
			const value = await readTangledLink<'file'>(target, options);
			return value && { kind: 'file', value };
		}
		case 'snippet': {
			const value = await readTangledLink<'snippet'>(target, options);
			return value && { kind: 'snippet', value };
		}
	}
}
