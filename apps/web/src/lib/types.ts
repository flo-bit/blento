import type { Blob } from '@atcute/lexicons';
import type { AppBskyActorDefs } from '@atcute/bluesky';

/** The legacy card shape, defined with the staged renderer's types. */
import type { Item } from './page/types.ts';
export type { Item };

export type PronounSet = {
	forms: string[];
};

export type PronounsRecord = {
	value?: {
		sets?: PronounSet[];
		displayMode?: string;
		createdAt?: string;
		updatedAt?: string;
	};
};

export type WebsiteData = {
	page: string;
	did: string;
	handle: string;

	publication: {
		url?: string;
		name?: string;
		description?: string;
		icon?: Blob;
		preferences?: {
			/**
			 * @deprecated
			 *
			 * use hideProfileSection instead
			 */
			hideProfile?: boolean;

			// use this instead
			hideProfileSection?: boolean;

			// 'side' (default on desktop) or 'top' (always top like mobile view)
			profilePosition?: 'side' | 'top';

			// theme colors
			accentColor?: string;
			baseColor?: string;
		};
	};
	profile: AppBskyActorDefs.ProfileViewDetailed;
	pronouns?: string;
	pronounsRecord?: PronounsRecord;

	additionalData: Record<string, unknown>;

	updatedAt: number;
	version?: number;
};
