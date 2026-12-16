/** Pages of several different sections, for the Advanced editor. */
import { blog } from './preview-blog.ts';
import { SITE, type Section } from './preview-content.ts';
import { essay } from './preview-essay.ts';
import { feed } from './preview-feed.ts';
import { magazine } from './preview-magazine.ts';
import { music } from './preview-music.ts';
import { webspace } from './preview-webspace.ts';
import { projects } from './preview-projects.ts';
import { studio } from './preview-studio.ts';
import { journal } from './preview-notes.ts';

/** The picker calls `carousel` Projects, `mosaic` Studio and `strip` Journal. */
export const previewLayouts = [
	'carousel',
	'mosaic',
	'strip',
	'blog',
	'feed',
	'essay',
	'magazine',
	'music',
	'webspace'
] as const;
export type PreviewLayout = (typeof previewLayouts)[number];
export const isPreviewLayout = (id: string): id is PreviewLayout =>
	previewLayouts.some((layout) => layout === id);

const layouts: Record<PreviewLayout, (origin: string) => Section[]> = {
	carousel: projects,
	mosaic: studio,
	strip: journal,
	blog,
	feed,
	essay,
	magazine,
	music,
	webspace
};

/** The page's sections, as an editor would store them. */
export const previewSections = (layout: PreviewLayout, origin = SITE) => layouts[layout](origin);
