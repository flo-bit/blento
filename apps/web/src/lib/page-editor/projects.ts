import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import { LIMITS, STATUSES, webUrl, type ProjectView } from '../page/projects.ts';
import type { EditorState } from './editor.svelte.ts';

type Patch = { [K in Exclude<keyof ProjectView, 'id'>]?: ProjectView[K] | null };
const fits = (value: string, limit: number) =>
	typeof value === 'string' && [...new Intl.Segmenter().segment(value)].length <= limit;
function issue(p: ProjectView) {
	if (!fits(p.name, LIMITS.name) || !p.name.trim())
		return 'Give the project a name up to 100 characters.';
	if (p.description !== undefined && !fits(p.description, LIMITS.description))
		return 'Use up to 300 characters for the description.';
	if (p.href !== undefined && !webUrl(p.href)) return 'Enter a web address.';
	if (p.status !== undefined && !Object.hasOwn(STATUSES, p.status)) return 'Unknown status.';
	if (
		!Array.isArray(p.links) ||
		p.links.length > LIMITS.links ||
		p.links.some((l) => !webUrl(l.href) || !fits(l.label, LIMITS.label))
	)
		return 'Check the links and use labels up to 50 characters.';
	for (const image of [p.icon, p.cover])
		if (
			image !== undefined &&
			(typeof image !== 'string' || !/^data:image\/(png|jpeg|webp|gif);base64,/.test(image))
		)
			return 'Unsupported image.';
}

// Kit preserves extension fields on the site theme across page and appearance edits. Keeping the
// guest collection here gives every section one source and every mutation one native history step.
export function collection(doc: PageDocument): ProjectView[] {
	const projects = (doc.site.value.theme as { localProjects?: ProjectView[] } | undefined)
		?.localProjects;
	return projects === undefined ? [] : projects;
}
export function validateProjects(doc: PageDocument) {
	const items = collection(doc);
	if (
		!Array.isArray(items) ||
		new Set(items.map((p) => p.id)).size !== items.length ||
		items.some((p) => typeof p.id !== 'string' || !/^[a-z0-9-]+$/.test(p.id) || issue(p))
	)
		throw new Error('Unsupported project draft');
}
function patch(project: ProjectView, fields: Patch) {
	const next = { ...project };
	for (const [k, v] of Object.entries(fields)) {
		if (v === null) delete next[k as keyof ProjectView];
		else Object.assign(next, { [k]: v });
	}
	return next;
}
export function guestProjects(ed: EditorState) {
	if (ed.did !== 'did:example:atmo-guest')
		throw new Error('Projects require the local guest editor.');
	const items = () => collection(ed.doc);
	function save(next: ProjectView[]) {
		return ed.edit((draft) => {
			draft.site.value.theme = {
				...(draft.site.value.theme as Record<string, unknown>),
				localProjects: next
			};
		});
	}
	function project(id: string) {
		return items().find((p) => p.id === id);
	}
	return {
		get views() {
			return items();
		},
		project,
		issue(id: string, fields: Patch) {
			const p = project(id);
			return p ? issue(patch(p, fields)) : 'This project changed.';
		},
		add(fields: { name: string; href?: string }[]) {
			const added = fields.map((p) => ({ ...p, id: crypto.randomUUID(), links: [] }));
			if (items().length + added.length > LIMITS.items) return { error: 'Use up to 500 projects.' };
			for (const p of added) {
				const error = issue(p);
				if (error) return { error };
			}
			return save([...items(), ...added])
				? { id: added[0].id }
				: { error: 'Could not add projects.' };
		},
		update(id: string, fields: Patch) {
			const p = project(id);
			if (!p) return false;
			const next = patch(p, fields);
			return !issue(next) && save(items().map((item) => (item === p ? next : item)));
		},
		move(id: string, to: number) {
			const next = [...items()];
			const from = next.findIndex((p) => p.id === id);
			if (from < 0 || from === to || to < 0 || to >= next.length) return false;
			next.splice(to, 0, ...next.splice(from, 1));
			return save(next);
		},
		remove(displayed: ProjectView) {
			if (project(displayed.id) !== displayed) return false;
			return save(items().filter((item) => item !== displayed));
		}
	};
}
