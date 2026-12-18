import { safeHttpUrl } from '@atmo-dev/kit/urls';

// Development guest sandbox only. No account records, consent or writes.
export const localProjects = import.meta.env.DEV && import.meta.env.VITE_LOCAL_PROJECTS === 'true';
export const LIMITS = {
	name: 100,
	description: 300,
	links: 8,
	label: 50,
	uri: 2000,
	items: 500
} as const;
export const STATUSES = {
	inProgress: 'In progress',
	released: 'Released',
	onHold: 'On hold',
	archived: 'Archived'
} as const;
export type Status = keyof typeof STATUSES;
export const LAYOUTS = { grid: 'Grid', directory: 'Directory', showcase: 'Showcase' } as const;
export type ProjectLayout = keyof typeof LAYOUTS;
export const layoutOf = (value: unknown): ProjectLayout =>
	typeof value === 'string' && Object.hasOwn(LAYOUTS, value) ? (value as ProjectLayout) : 'grid';
export const webUrl = (value: unknown) =>
	typeof value === 'string' && value.length <= LIMITS.uri ? safeHttpUrl(value) : undefined;

export interface ProjectView {
	id: string;
	name: string;
	description?: string;
	href?: string;
	icon?: string;
	cover?: string;
	links: { href: string; label: string }[];
	status?: Status;
}
