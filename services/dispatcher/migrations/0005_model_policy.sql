ALTER TABLE model_usage ADD COLUMN provider TEXT NOT NULL DEFAULT 'openai';
ALTER TABLE model_usage ADD COLUMN backend TEXT NOT NULL DEFAULT 'codex';
ALTER TABLE model_usage ADD COLUMN policy_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE model_usage ADD COLUMN policy_hash TEXT;
UPDATE model_usage SET backend = 'http' WHERE stage = 'plan';
