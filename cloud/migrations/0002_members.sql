-- Additive. Existing shelf keys stay assigned exclusively to the original owner.
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE COLLATE NOCASE,
  role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
  created INTEGER NOT NULL,
  last_login INTEGER NOT NULL DEFAULT 0,
  disabled INTEGER NOT NULL DEFAULT 0,
  api TEXT NOT NULL DEFAULT 'off' CHECK(api IN ('off','pending','on')),
  embed TEXT NOT NULL DEFAULT 'off' CHECK(embed IN ('off','pending','on')),
  published INTEGER NOT NULL DEFAULT 1 CHECK(published IN (0,1)),
  used_invite TEXT,
  shortcut TEXT,
  CHECK((id='owner')=(role='admin'))
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS member_invite ON members(used_invite);
INSERT OR IGNORE INTO members(id,role,created,api,embed) VALUES ('owner','admin',unixepoch()*1000,'on','on');
CREATE TABLE IF NOT EXISTS links (
  uid TEXT NOT NULL REFERENCES members(id),
  provider TEXT NOT NULL,
  sealed TEXT NOT NULL,
  changed INTEGER NOT NULL,
  PRIMARY KEY(uid,provider)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS site (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS tickets (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ticket_expiry ON tickets(expires);
