/** Blento's hooks for the staged card views (`#lib/page/context.ts`). */
import { goto } from '$app/navigation';
import { user } from '#lib/atproto/index.ts';
import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
import { getCDNImageBlobUrl, getHandleOrDid } from '#lib/atproto/methods.ts';
import { openImageViewer } from '#lib/components/image-viewer/imageViewer.svelte.ts';
import { qrOverlay } from '#lib/components/qr/qrOverlay.svelte.ts';
import type { PageViewHost, QrAction } from '#lib/page/context.ts';

export function blentoPageHost(did: string): PageViewHost {
	return {
		did,
		blobUrl: (owner, blob) => getCDNImageBlobUrl({ did: owner, blob }),
		qr: qrOverlay as QrAction,
		openImage: openImageViewer,
		login() {
			if (user.isLoggedIn && user.profile) {
				goto('/' + getHandleOrDid(user.profile) + '/edit', {});
			} else {
				atProtoLoginModalState.show();
			}
		}
	};
}
