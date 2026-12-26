CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('scheduled', 'live', 'completed')),
  innings INTEGER NOT NULL DEFAULT 1 CHECK (innings IN (1, 2)),
  cycle INTEGER NOT NULL DEFAULT 1 CHECK (cycle > 0),
  last_seq BIGINT NOT NULL DEFAULT 0,
  current_over INTEGER NOT NULL DEFAULT 1,
  over_legal_balls INTEGER NOT NULL DEFAULT 0,
  over_started BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS balls (
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seq BIGINT NOT NULL,
  innings INTEGER NOT NULL CHECK (innings IN (1, 2)),
  cycle INTEGER NOT NULL DEFAULT 1 CHECK (cycle >= 0),
  over_number INTEGER NOT NULL DEFAULT 1,
  batter_runs INTEGER NOT NULL DEFAULT 0 CHECK (batter_runs >= 0),
  extra_runs INTEGER NOT NULL DEFAULT 0 CHECK (extra_runs >= 0),
  extra_type TEXT,
  total_runs INTEGER NOT NULL CHECK (total_runs >= 0),
  is_wicket BOOLEAN NOT NULL DEFAULT false,
  is_legal BOOLEAN NOT NULL DEFAULT true,
  outcome TEXT NOT NULL,
  commentary TEXT,
  striker TEXT,
  bowler TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, seq)
);

ALTER TABLE matches ADD COLUMN IF NOT EXISTS current_over INTEGER NOT NULL DEFAULT 1;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS over_legal_balls INTEGER NOT NULL DEFAULT 0;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS over_started BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS cycle INTEGER NOT NULL DEFAULT 1;
ALTER TABLE balls ADD COLUMN IF NOT EXISTS over_number INTEGER NOT NULL DEFAULT 1;
ALTER TABLE balls ADD COLUMN IF NOT EXISTS cycle INTEGER NOT NULL DEFAULT 1;
ALTER TABLE balls ADD COLUMN IF NOT EXISTS commentary TEXT;

CREATE TABLE IF NOT EXISTS predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  innings INTEGER NOT NULL CHECK (innings IN (1, 2)),
  cycle INTEGER NOT NULL DEFAULT 1 CHECK (cycle >= 0),
  over_number INTEGER NOT NULL CHECK (over_number > 0),
  bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  points INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT predictions_match_user_cycle_innings_over_key UNIQUE (match_id, user_id, cycle, innings, over_number)
);

ALTER TABLE predictions ADD COLUMN IF NOT EXISTS cycle INTEGER NOT NULL DEFAULT 1;
ALTER TABLE predictions DROP CONSTRAINT IF EXISTS predictions_match_id_user_id_innings_over_number_key;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'predictions_match_user_cycle_innings_over_key'
  ) THEN
    ALTER TABLE predictions ADD CONSTRAINT predictions_match_user_cycle_innings_over_key
      UNIQUE (match_id, user_id, cycle, innings, over_number);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO matches (id, home_team, away_team, status)
VALUES ('demo', 'Mumbai Meteors', 'Delhi Dynamos', 'live')
ON CONFLICT (id) DO NOTHING;

-- Earlier demo versions ran one innings past its T20 limit and recorded no batter names.
-- Keep those deliveries as cycle 0 history and start the active scoreboard cleanly.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM matches m
    WHERE m.id = 'demo' AND (
      m.current_over > 20 OR
      (SELECT COUNT(*) FROM balls b WHERE b.match_id = m.id AND b.innings = m.innings AND b.cycle = m.cycle AND b.is_wicket) >= 10
    )
  ) THEN
    UPDATE balls SET cycle = 0 WHERE match_id = 'demo' AND cycle = 1;
    UPDATE predictions SET cycle = 0 WHERE match_id = 'demo' AND cycle = 1;
    UPDATE matches SET innings = 1, cycle = cycle + 1, current_over = 1,
      over_legal_balls = 0, over_started = false, status = 'live'
      WHERE id = 'demo';
  END IF;
END $$;
