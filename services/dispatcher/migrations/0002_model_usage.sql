CREATE TABLE model_usage (
  job_id TEXT NOT NULL REFERENCES jobs(job_id),
  stage TEXT NOT NULL CHECK (stage IN ('plan', 'code', 'repair')),
  attempt INTEGER NOT NULL CHECK (attempt IN (1, 2)),
  month TEXT NOT NULL,
  model TEXT NOT NULL,
  reserved_microusd INTEGER NOT NULL CHECK (reserved_microusd > 0),
  cost_microusd INTEGER CHECK (cost_microusd >= 0),
  cost_status TEXT NOT NULL DEFAULT 'reserved' CHECK (cost_status IN ('reserved', 'unknown', 'estimated', 'actual')),
  usage_source TEXT,
  input_tokens INTEGER,
  cache_read_tokens INTEGER,
  cache_write_tokens INTEGER,
  output_tokens INTEGER,
  reasoning_tokens INTEGER,
  created_at INTEGER NOT NULL,
  settled_at INTEGER,
  PRIMARY KEY (job_id, stage, attempt)
);
CREATE INDEX usage_month ON model_usage(month);

CREATE TRIGGER retain_unknown_usage AFTER UPDATE OF status ON jobs
WHEN OLD.status = 'RUNNING' AND NEW.status <> 'RUNNING'
BEGIN
  UPDATE model_usage SET cost_status = 'unknown', usage_source = 'unavailable', settled_at = NEW.updated_at
    WHERE job_id = NEW.job_id AND cost_status = 'reserved';
END;
