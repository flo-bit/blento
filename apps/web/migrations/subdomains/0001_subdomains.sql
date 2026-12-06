-- Free subdomains (<name>.atmo.page), in their own D1 database (binding SUBDOMAINS_DB).
-- Apply: pnpm exec wrangler d1 migrations apply <database> --remote [--env <env>]

-- One row per claimed name. UNIQUE(name) and UNIQUE(did): one owner per name, one name per account.
CREATE TABLE IF NOT EXISTS subdomains (
  name TEXT PRIMARY KEY,
  did TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

-- Names nobody else may claim yet. Released names: held for the previous owner (did) until
-- `until`. Revoked names: did NULL and until NULL, held for good.
CREATE TABLE IF NOT EXISTS subdomain_holds (
  name TEXT PRIMARY KEY,
  did TEXT,
  reason TEXT NOT NULL,
  until INTEGER
);

-- Accounts that may not claim any name (set by a moderator on revoke).
CREATE TABLE IF NOT EXISTS subdomain_bans (
  did TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);

-- The database itself refuses held names and banned accounts, so every write path is covered.
CREATE TRIGGER IF NOT EXISTS subdomains_guard BEFORE INSERT ON subdomains
WHEN EXISTS (
    SELECT 1 FROM subdomain_holds h
    WHERE h.name = NEW.name
      AND (h.did IS NULL OR h.did <> NEW.did)
      AND (h.until IS NULL OR h.until > unixepoch())
  )
  OR EXISTS (SELECT 1 FROM subdomain_bans b WHERE b.did = NEW.did)
BEGIN
  SELECT RAISE(ABORT, 'subdomain unavailable');
END;

-- The same for renames in place (the app only inserts, but a manual UPDATE must not bypass it).
CREATE TRIGGER IF NOT EXISTS subdomains_guard_update BEFORE UPDATE OF name, did ON subdomains
WHEN EXISTS (
    SELECT 1 FROM subdomain_holds h
    WHERE h.name = NEW.name
      AND (h.did IS NULL OR h.did <> NEW.did)
      AND (h.until IS NULL OR h.until > unixepoch())
  )
  OR EXISTS (SELECT 1 FROM subdomain_bans b WHERE b.did = NEW.did)
BEGIN
  SELECT RAISE(ABORT, 'subdomain unavailable');
END;
