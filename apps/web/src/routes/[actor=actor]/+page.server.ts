import { loadActorPage } from '#lib/website/data/page.server.ts';

// A person's page. Without an actor, `/` is the homepage (or the owner's page on a custom
// domain): see src/routes/+page.server.ts.
export const load = loadActorPage;
