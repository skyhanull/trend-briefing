ALTER TABLE collection_runs
    ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'Python Insider';
