// Values for client components only. There is deliberately no Kit server or session.
import { local } from './paths.mjs';

export const dev = true;
export const browser = true;
export const page = {
	data: {},
	state: {},
	get url() {
		return new URL(location.href);
	}
};
export const PUBLIC_DOMAIN = location.origin;
export const PUBLIC_ATMO_WRITE = '0';
export const PUBLIC_ATMO_WRITE_DIDS = undefined;
export const PUBLIC_HOMEPAGE = '1';
export const PUBLIC_GIPHY_API_TOKEN = '';
export const PUBLIC_SUBDOMAINS = 'true';
export const PUBLIC_SUBDOMAIN_ROOT = 'atmo.example';
export const PUBLIC_BSKY_API_URL = 'https://api.example';
export const PUBLIC_SIGNUP_PDS_URL = 'https://offline.example';
export const PUBLIC_PLC_URL = PUBLIC_SIGNUP_PDS_URL;
export const PUBLIC_CDN_URL = location.origin;
export const PUBLIC_DOH_URL = PUBLIC_SIGNUP_PDS_URL;
export const PUBLIC_HANDLE = 'mina.example';
export function replaceState(url: string, state: unknown) {
	history.replaceState(state, '', url);
}
export function goto(url: string) {
	if (local(url)) location.assign(url);
}
