import { site } from './session.ts';
export { subdomainRoot } from '#lib/subdomains/host.ts';
export const subdomainUrl = (name: string) =>
	`${location.origin}${site}/as-${encodeURIComponent(name)}.atmo.example`;
