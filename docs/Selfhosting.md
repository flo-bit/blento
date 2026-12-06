# Selfhosting with cloudflare workers

I currently advise everyone to _not_ selfhost, as long as this project is still in the beginning stages with lots of changes every day, isntead I'd suggest setting up a custom domain (see [here](./CustomDomain.md)) and only later once this project is more stable to selfhost, thanks to the magic of atproto, you'll just have to change where your domain points to and setup the selfhosted version and your content will magically transfer over.

If you do still want to give selfhosting a try now, some features/cards may break on your selfhosted version, in that case sync with the upstream repo.

1. fork this repo
2. create a cloudflare worker application and connect it to your fork
3. change the vars in `wrangler.jsonc` (including https:// in the PUBLIC_DOMAIN var!)

```json
	"vars": {
		"PUBLIC_HANDLE": "your-bluesky-handle",
		"PUBLIC_IS_SELFHOSTED": "true",
		"PUBLIC_DOMAIN": "https://your-cloudflare-worker-or-custom-domain.com"
	}
```

4. remove the kv_namespaces from the `wrangler.jsonc`

```json
"kv_namespaces": [
	{
		"binding": "USER_DATA_CACHE",
		"id": "d6ff203259de48538d332b0a5df258a7",
		"remote": true
	}
]
```

5. optionally to improve performance: create your own kv store by running `npx wrangler kv namespace create USER_DATA_CACHE` and when asked add it to the `wrangler.jsonc`

DONE :) your blento should be live after a minute or two at `your-cloudflare-worker-or-custom-domain.com` and you can edit it by signing in with your bluesky account at `your-cloudflare-worker-or-custom-domain.com/edit`

6. some cards need their own additional env keys, if you have these cards in your profile, create your keys and add them to your cloudflare worker

- github profile: GITHUB_TOKEN (token with public_repo access)
- map: no token needed (uses OpenFreeMap)

## Sign-in

Signing in (to edit) needs two Worker secrets. Generate them and add them with Wrangler:

```sh
pnpm --filter @blento/web exec atproto-oauth secret | npx wrangler secret put COOKIE_SECRET
pnpm --filter @blento/web exec atproto-oauth keygen | npx wrangler secret put CLIENT_ASSERTION_KEY
```

Without `COOKIE_SECRET` the site still renders, signed out.

Sessions are stored in the first of these that is bound:

1. `OAUTH_DB`, a D1 database that holds nothing else (recommended: strongly consistent, and the
   lock for token refresh lives in the same row). Create it, add the commented binding in
   `wrangler.jsonc`, and apply `apps/web/migrations/oauth`:
   `npx wrangler d1 create blento-oauth`, then
   `npx wrangler d1 migrations apply blento-oauth --remote`.
2. `OAUTH_SESSIONS`, a KV namespace. KV is eventually consistent: a token refreshed in one
   location can be unknown in another for a while, which can sign that person out.
   Login state for a sign-in in progress uses the `OAUTH_STATES` KV namespace. Outside `pnpm dev`, a
   missing store binding makes sign-in fail with an error naming it; only the dev server falls back to
   memory.
   Switching the session store signs everyone out once.
