import json
import re
import sys
from datetime import date, datetime, timedelta
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from zoneinfo import ZoneInfo

import pandas as pd
from fastapi import HTTPException
from psycopg.types.json import Jsonb

from .database import connect
from .routers.search import parse_date, plain_text, request_naver

SEOUL = ZoneInfo("Asia/Seoul")
KEYWORDS = ("React", "Next.js", "TypeScript", "WebGPU", "Claude", "ChatGPT",
            "AI 에이전트", "Docker", "Python", "PostgreSQL")


def previous_week(as_of):
    return as_of - timedelta(days=as_of.weekday() + 7)


def article_url(raw):
    try:
        parsed = urlsplit(raw)
        if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username or parsed.password:
            return ""
        query = urlencode(sorted((key, value) for key, value in parse_qsl(parsed.query, keep_blank_values=True)
                                 if not key.lower().startswith("utm_") and key.lower() not in {"fbclid", "gclid"}))
        return urlunsplit((parsed.scheme, parsed.netloc.lower(), parsed.path or "/", query, ""))
    except ValueError:
        return ""


def collect(since):
    articles = {}
    raw_count = 0
    incomplete = []
    for keyword in KEYWORDS:
        for offset in range(1, 1000, 100):
            params = urlencode(dict(query=keyword, display=100, start=offset, sort="date"))
            try:
                items = request_naver("/search/v1/news?" + params)["items"]
            except (HTTPException, KeyError):
                incomplete.append(keyword)
                break
            raw_count += len(items)
            dates = []
            for item in items:
                published = parse_date(item, "news")
                if not published:
                    continue
                published = date.fromisoformat(published)
                dates.append(published)
                if published < since:
                    continue
                url = article_url(item.get("originallink") or item.get("link") or "")
                title = plain_text(item.get("title") or "")
                if url and title:
                    domain = urlsplit(url).hostname.removeprefix("www.")
                    articles[url] = (url, title, plain_text(item.get("description") or ""), domain, published)
            if len(items) < 100 or (dates and min(dates) < since):
                break
        else:
            incomplete.append(keyword)

    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.executemany(
                """
                INSERT INTO analysis_news (url, title, description, domain, published_on)
                VALUES (%s,%s,%s,%s,%s)
                ON CONFLICT (url) DO UPDATE SET title = excluded.title, description = excluded.description
                """,
                list(articles.values()),
            )
        connection.execute(
            "INSERT INTO analysis_collection (raw_count, unique_count, incomplete_keywords) VALUES (%s,%s,%s)",
            (raw_count, len(articles), incomplete),
        )
    print(json.dumps(dict(raw=raw_count, unique=len(articles), incomplete=incomplete), ensure_ascii=False))
    if not articles and incomplete:
        raise SystemExit(1)


def analyze(rows, start):
    dates = [start + timedelta(days=offset) for offset in range(-7, 7)]
    frame = pd.DataFrame.from_records(rows, columns=["url", "title", "description", "domain", "published_on"])
    frame = frame.drop_duplicates("url")
    frame["text"] = frame["title"] + " " + frame["description"]
    previous_total = int(frame["published_on"].lt(start).sum())
    current_total = len(frame) - previous_total
    keywords = []
    for keyword in KEYWORDS:
        pattern = rf"(?<![A-Za-z0-9]){re.escape(keyword)}(?![A-Za-z0-9])"
        matches = frame[frame["text"].str.contains(pattern, case=False, regex=True, na=False)]
        counts = matches.groupby("published_on").size()
        series = [dict(date=day.isoformat(), count=int(counts.get(day, 0))) for day in dates]
        previous = sum(day["count"] for day in series[:7])
        current = sum(day["count"] for day in series[7:])
        if not (previous or current):
            continue
        current_articles = matches[matches["published_on"].ge(start)]
        peak = max(series[7:], key=lambda day: day["count"])
        peak_rows = current_articles[current_articles["published_on"].eq(date.fromisoformat(peak["date"]))]
        keywords.append(dict(
            keyword=keyword, previous=previous, current=current, change=current - previous,
            previous_share=round(previous * 100 / previous_total, 2) if previous_total else None,
            current_share=round(current * 100 / current_total, 2) if current_total else None,
            previous_domains=int(matches[matches["published_on"].lt(start)]["domain"].nunique()),
            domains=int(current_articles["domain"].nunique()), daily=series,
            peak_date=peak["date"] if current else None,
            title_duplicates=int(current_articles["title"].str.lower().str.replace(r"[^\w]", "", regex=True).duplicated().sum()),
            articles=peak_rows[["url", "title", "domain"]].head(5).to_dict("records"),
        ))
    return dict(previous_total=previous_total, current_total=current_total, keywords=keywords)


def materialize(start):
    with connect() as connection:
        rows = connection.execute(
            """SELECT url, title, description, domain, published_on FROM analysis_news
            WHERE published_on >= %s AND published_on < %s ORDER BY published_on, url""",
            (start - timedelta(days=7), start + timedelta(days=7)),
        ).fetchall()
        quality = connection.execute(
            """SELECT raw_count, unique_count, incomplete_keywords,
                collected_at::text AS collected_at FROM analysis_collection
            ORDER BY collected_at DESC LIMIT 1"""
        ).fetchone()
        report = analyze(rows, start)
        report["previous_start"] = (start - timedelta(days=7)).isoformat()
        report["latest_observed"] = max((row["published_on"] for row in rows), default=start).isoformat() if rows else None
        report.update(week_start=start.isoformat(), week_end=(start + timedelta(days=6)).isoformat(), collection=quality)
        connection.execute(
            """INSERT INTO analysis_weekly (week_start, report) VALUES (%s, %s)
            ON CONFLICT (week_start) DO UPDATE SET report = excluded.report""",
            (start, Jsonb(report)),
        )
    print(f"{start}: analyzed {report['previous_total'] + report['current_total']} unique articles")


if __name__ == "__main__":
    operation, *args = sys.argv[1:]
    as_of = date.fromisoformat(args[1]) if args[:1] == ["--as-of"] else datetime.now(SEOUL).date()
    week = previous_week(as_of)
    if operation == "collect":
        collect(week - timedelta(days=7))
    elif operation == "analyze":
        materialize(week)
    else:
        raise SystemExit("Expected collect or analyze")
