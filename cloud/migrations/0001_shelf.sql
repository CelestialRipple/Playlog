-- Only game and movie cache entries, plus sealed PSN session state.
CREATE TABLE IF NOT EXISTS shelf (
  k TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated INTEGER NOT NULL
) WITHOUT ROWID;
