from datetime import UTC
from email.utils import parsedate_to_datetime
from urllib.request import urlopen
from xml.etree import ElementTree

from app.database import connect

RSS_FEEDS = {
    "Python Insider": "https://blog.python.org/rss.xml",
    "Chrome for Developers": "https://developer.chrome.com/static/blog/feed.xml",
}
ARTICLE_LIMIT = 20


def parse_published_at(raw_date):
    if not raw_date:
        return None

    try:
        published_at = parsedate_to_datetime(raw_date)
    except (ValueError, OverflowError):
        return None

    return published_at.replace(tzinfo=UTC) if published_at.tzinfo is None else published_at


def collect_articles(source, rss_url):
    with connect() as connection:
        run = connection.execute(
            "INSERT INTO collection_runs (source) VALUES (%s) RETURNING id",
            (source,),
        ).fetchone()
    run_id = run["id"]

    fetched = 0
    try:
        with urlopen(rss_url, timeout=10) as response:
            feed = ElementTree.parse(response)
        if feed.getroot().find("channel") is None:
            raise ValueError("Expected an RSS channel")
        articles = feed.findall("./channel/item")[:ARTICLE_LIMIT]
        fetched = len(articles)
        inserted = duplicates = failed = 0

        with connect() as connection:
            for item in articles:
                title = item.findtext("title", default="").strip()
                url = item.findtext("link", default="").strip()
                if not title or not url:
                    failed += 1
                    continue

                article = {
                    "title": title,
                    "url": url,
                    "source": source,
                    "content": item.findtext("description", default=""),
                    "published_at": parse_published_at(item.findtext("pubDate")),
                }
                result = connection.execute(
                    """
                    INSERT INTO articles (title, url, source, content, published_at)
                    VALUES (%(title)s, %(url)s, %(source)s, %(content)s, %(published_at)s)
                    ON CONFLICT (url) DO NOTHING
                    """,
                    article,
                )
                if result.rowcount == 1:
                    inserted += 1
                else:
                    duplicates += 1
                    if article["published_at"] is not None:
                        connection.execute(
                            """
                            UPDATE articles SET published_at = %(published_at)s
                            WHERE url = %(url)s AND published_at IS NULL
                            """,
                            article,
                        )

            connection.execute(
                """
                UPDATE collection_runs SET finished_at = now(), status = %s,
                    fetched_count = %s, inserted_count = %s, duplicate_count = %s,
                    failed_count = %s, error = %s
                WHERE id = %s
                """,
                (
                    "partial" if failed else "succeeded",
                    len(articles),
                    inserted,
                    duplicates,
                    failed,
                    "RSS entries missing title or link" if failed else None,
                    run_id,
                ),
            )
    except Exception as error:
        with connect() as connection:
            connection.execute(
                """
                UPDATE collection_runs SET finished_at = now(), status = 'failed',
                    fetched_count = %s, error = %s
                WHERE id = %s
                """,
                (fetched, type(error).__name__, run_id),
            )
        raise

    print(f"Run {run_id} ({source}): fetched={len(articles)} inserted={inserted} duplicates={duplicates} failed={failed}")


if __name__ == "__main__":
    failed_sources = []
    for source, rss_url in RSS_FEEDS.items():
        try:
            collect_articles(source, rss_url)
        except Exception as error:
            print(f"{source} collection failed: {type(error).__name__}")
            failed_sources.append(source)
    if failed_sources:
        raise SystemExit(1)
