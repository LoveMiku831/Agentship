CREATE TABLE deliveries (
  delivery_id TEXT PRIMARY KEY,
  issue_id TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSED', 'IGNORED', 'FAILED')),
  next_attempt_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX deliveries_due ON deliveries(status, next_attempt_at);

CREATE TABLE jobs (
  job_id TEXT PRIMARY KEY,
  source TEXT NOT NULL CHECK (source IN ('manual', 'linear')),
  issue_id TEXT,
  revision_hash TEXT NOT NULL,
  retry_generation INTEGER NOT NULL DEFAULT 0,
  ticket_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'QUEUED', 'DISPATCHING', 'RUNNING', 'PR_OPEN', 'MERGED', 'DEPLOYED', 'FAILED',
    'BLOCKED_BUDGET', 'NEEDS_REVIEW', 'CANCELED', 'NO_CHANGE', 'DEPLOY_FAILED'
  )),
  stage TEXT,
  dispatch_attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL,
  run_id TEXT,
  run_attempt INTEGER,
  base_sha TEXT,
  pr_number INTEGER,
  pr_url TEXT,
  merge_sha TEXT,
  deployment_url TEXT,
  error_code TEXT,
  result_event TEXT,
  notified_status TEXT,
  notify_attempts INTEGER NOT NULL DEFAULT 0,
  next_notify_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (issue_id, revision_hash, retry_generation)
);

-- D1 arbitrates admission across overlapping cron, webhook and manual runs.
CREATE UNIQUE INDEX single_running_job ON jobs((1)) WHERE status IN ('DISPATCHING', 'RUNNING');
CREATE INDEX jobs_due ON jobs(status, next_attempt_at, created_at);
CREATE INDEX jobs_issue ON jobs(issue_id, status);
CREATE INDEX jobs_pr ON jobs(pr_number);
