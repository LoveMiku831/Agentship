CREATE TABLE deployments (
  event_id TEXT PRIMARY KEY,
  sha TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('DEPLOYED', 'DEPLOY_FAILED')),
  url TEXT NOT NULL,
  run_id TEXT NOT NULL,
  run_attempt INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX deployments_recent ON deployments(created_at DESC);
