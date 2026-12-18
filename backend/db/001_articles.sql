CREATE TABLE articles (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    url text NOT NULL UNIQUE,
    title text NOT NULL,
    source text NOT NULL,
    published_at timestamptz,
    content text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
