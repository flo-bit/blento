-- The INSERT guard from 0001, for renames in place too: the app only inserts, but a manual
-- UPDATE must not move a row onto a held name or to a banned account.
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
