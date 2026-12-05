-- OAuth sessions for @svelte-atproto/oauth's cloudflareD1Sessions (the output of d1SessionSchema()).
-- This database holds nothing else: the rows contain refresh tokens and DPoP private keys.
CREATE TABLE IF NOT EXISTS oauth_sessions (
	did TEXT PRIMARY KEY,
	session_json TEXT,
	lease_id TEXT,
	lease_expires_at INTEGER,
	committed_leases TEXT NOT NULL DEFAULT '[]',
	issued_at INTEGER,
	refreshed_at INTEGER,
	access_token_expires_at INTEGER,
	confidential INTEGER,
	issuer TEXT,
	written_at INTEGER
) WITHOUT ROWID;
