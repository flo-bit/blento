/** An `actor.rpg.sprite` record and the sheet URL the card draws. */
export type RpgSpriteRecord = {
	rows: number;
	columns: number;
	frames: number;
	width: number;
	height: number;
	frameWidth: number;
	frameHeight: number;
	isCustom?: boolean;
	createdAt?: string;
	spriteSheet: {
		$type: 'blob';
		ref: { $link: string };
		mimeType: string;
		size: number;
	};
};

export type RpgActorData = {
	sprite: RpgSpriteRecord;
	url: string;
} | null;
