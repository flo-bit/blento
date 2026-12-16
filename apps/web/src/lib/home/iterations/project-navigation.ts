import { projectPages } from './preview-projects.ts';
import { layouts } from './SwitcherLayouts.ts';

export const findProject = (slug: string | null) => projectPages.find((item) => item.slug === slug);

/** Keep the sampler's style and colors in every link, including links opened in a new tab. */
export function projectMenu(url: Pick<URL, 'pathname' | 'search'>) {
	const params = new URLSearchParams(url.search);
	params.set('layout', 'carousel');
	params.delete('post');
	params.delete('project');
	const index = layouts.find(({ id }) => id === 'carousel')!;
	return [
		{ label: index.name, href: `${url.pathname}?${params}`, slug: undefined, cover: undefined },
		...projectPages.map(({ title, slug, cover }) => {
			params.set('project', slug);
			return { label: title, href: `${url.pathname}?${params}`, slug, cover };
		})
	];
}
