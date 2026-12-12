ALTER TABLE jobs ADD COLUMN run_started_at INTEGER;
ALTER TABLE jobs ADD COLUMN run_finished_at INTEGER;
ALTER TABLE jobs ADD COLUMN first_pass INTEGER CHECK (first_pass IN (0, 1));
