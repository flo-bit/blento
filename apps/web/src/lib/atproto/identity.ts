import {
	CompositeHandleResolver,
	DohJsonHandleResolver,
	WellKnownHandleResolver,
	XrpcHandleResolver
} from '@atcute/identity-resolver';
import { PUBLIC_HANDLE_RESOLVER_URL } from '$app/env/public';
import { DOH_RESOLVER } from './settings';

/** OAuth and public reads must resolve identities on the same network. */
export function createHandleResolver() {
	if (PUBLIC_HANDLE_RESOLVER_URL) {
		return new XrpcHandleResolver({ serviceUrl: PUBLIC_HANDLE_RESOLVER_URL });
	}
	return new CompositeHandleResolver({
		methods: {
			dns: new DohJsonHandleResolver({ dohUrl: DOH_RESOLVER }),
			http: new WellKnownHandleResolver()
		}
	});
}
