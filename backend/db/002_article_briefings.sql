CREATE TABLE IF NOT EXISTS article_briefings (
    article_id bigint PRIMARY KEY REFERENCES articles(id) ON DELETE CASCADE,
    summary text NOT NULL,
    why_read text NOT NULL,
    evidence text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
