CREATE TABLE IF NOT EXISTS analysis_news (
    url text PRIMARY KEY,
    title text NOT NULL,
    description text NOT NULL,
    domain text NOT NULL,
    published_on date NOT NULL
);
CREATE INDEX IF NOT EXISTS analysis_news_date ON analysis_news (published_on);
CREATE TABLE IF NOT EXISTS analysis_collection (
    collected_at timestamptz PRIMARY KEY DEFAULT now(),
    raw_count integer NOT NULL,
    unique_count integer NOT NULL,
    incomplete_keywords text[] NOT NULL
);
CREATE TABLE IF NOT EXISTS analysis_weekly (
    week_start date PRIMARY KEY,
    report jsonb NOT NULL
);
