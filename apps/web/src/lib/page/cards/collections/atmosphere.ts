import {
	BookOpen,
	Bookmark,
	Camera,
	Database,
	Film,
	GitBranch,
	Layers,
	Music,
	Newspaper,
	type IconNode
} from '@sketchyicons/svelte';

import {
	atmoPage,
	bluesky,
	grain,
	plyr,
	popfeed,
	semble,
	standardSite,
	tangled,
	type Logo
} from '@atmo-dev/kit/logos';

// describeRepo is already reduced to namespace pairs in loads.ts. These describe
// public record formats, never the client used to write them or a record count.
const names = new Map<string, [string, IconNode, Logo?, string?]>([
	['bsky.app', ['Bluesky', Layers, bluesky, 'https://bsky.app/profile/']],
	['grain.social', ['Grain', Camera, grain, 'https://grain.social/profile/']],
	['tangled.org', ['Tangled', GitBranch, tangled]],
	['tangled.sh', ['Tangled', GitBranch, tangled]],
	['cosmik.network', ['Semble', Bookmark, semble]],
	['popfeed.social', ['Popfeed', Film, popfeed]],
	['teal.fm', ['Teal', Music]],
	['plyr.fm', ['plyr.fm', Music, plyr]],
	['rocksky.app', ['Rocksky', Music]],
	['standard.site', ['Articles', Newspaper, standardSite]],
	['dasl.ing', ['Minis', Layers]],
	['atmo.page', ['Pages', BookOpen, atmoPage]]
]);

export function atmosphere(domain: string, did: string) {
	const [name, icon, logo, profile] = names.get(domain) ?? [domain, Database];
	const [authority, tld] = domain.split('.');
	const records = `https://pdsls.dev/at://${did}#collections:${encodeURIComponent(`${tld}.${authority}`)}`;
	return {
		domain,
		name,
		icon,
		logo,
		records,
		href: profile ? profile + did : records,
		profile: !!profile
	};
}
