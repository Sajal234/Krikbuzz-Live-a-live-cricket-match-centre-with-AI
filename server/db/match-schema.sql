CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('scheduled', 'live', 'completed')),
  innings INTEGER NOT NULL DEFAULT 1 CHECK (innings IN (1, 2)),
  last_seq BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS balls (
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seq BIGINT NOT NULL,
  innings INTEGER NOT NULL CHECK (innings IN (1, 2)),
  batter_runs INTEGER NOT NULL DEFAULT 0 CHECK (batter_runs >= 0),
  extra_runs INTEGER NOT NULL DEFAULT 0 CHECK (extra_runs >= 0),
  extra_type TEXT,
  total_runs INTEGER NOT NULL CHECK (total_runs >= 0),
  is_wicket BOOLEAN NOT NULL DEFAULT false,
  is_legal BOOLEAN NOT NULL DEFAULT true,
  outcome TEXT NOT NULL,
  striker TEXT,
  bowler TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, seq)
);

INSERT INTO matches (id, home_team, away_team, status)
VALUES ('demo', 'Mumbai Meteors', 'Delhi Dynamos', 'live')
ON CONFLICT (id) DO NOTHING;
