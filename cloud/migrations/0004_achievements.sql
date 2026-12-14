-- One resumable scan per connected account and platform. No account credentials here.
CREATE TABLE IF NOT EXISTS achievement_jobs (
  uid TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('steam','psn','xbox')),
  binding TEXT NOT NULL,
  started INTEGER NOT NULL,
  due INTEGER NOT NULL,
  leased INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0,
  manual INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (uid, provider)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS achievement_due ON achievement_jobs(due);
