/**
 * The projects a page shows, for every Projects section: the published page sets them from its
 * render, the editor from its local drafts. `null`: they could not be read. Plain data, so the
 * published view never imports the editor.
 */
import { getContext, setContext } from 'svelte';
import type { ProjectView } from './projects.ts';

const KEY = Symbol('projects');

export interface ProjectsSource {
	projects(): ProjectView[] | null | undefined;
}

export const setProjects = (source: ProjectsSource) => setContext(KEY, source);
export const getProjects = () => getContext<ProjectsSource | undefined>(KEY);
