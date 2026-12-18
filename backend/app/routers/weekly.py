from datetime import datetime, timedelta
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException

from ..database import connect
from .account import current_user
from .search import request_naver

router = APIRouter()


def aggregate(rows):
    topics = {}
    for row in rows:
        date = row["briefing_date"].isoformat()
        for topic in row["topics"]:
            issues = topics.setdefault(topic["id"], {"label": topic["label"], "issues": {}})["issues"]
            for issue in topic["issues"]:
                review = issue.get("review") or {}
                if review.get("status") == "excluded":
                    continue
                item = issues.setdefault(issue["keyword"], {
                    "keyword": issue["keyword"], "appearances": 0, "first_date": date,
                    "first_rank": issue["rank"], "articles": {},
                })
                item["appearances"] += 1
                item["last_date"] = date
                item["last_rank"] = issue["rank"]
                for article in issue["articles"]:
                    item["articles"].setdefault(article["url"], article)
                if review.get("status") == "edited":
                    item["reviewed_summary"] = review["summary"]

    report = []
    for topic_id, topic in topics.items():
        ranked = sorted(topic["issues"].values(), key=lambda issue: (-issue["appearances"], issue["last_rank"], issue["keyword"]))
        if ranked:
            report.append({"id": topic_id, "label": topic["label"], "issues": [
                {**issue, "article_count": len(issue["articles"]), "articles": list(issue["articles"].values())[:5]}
                for issue in ranked[:3]
            ]})
    return report


def review_metrics(connection, user_id, start, end):
    return connection.execute(
        """
        WITH reviews AS (
            SELECT issue.item -> 'review' ->> 'status' AS status,
                   issue.item -> 'review' ->> 'reason_code' AS reason
            FROM daily_briefings AS briefing
            CROSS JOIN LATERAL jsonb_array_elements(briefing.topics) AS topic(item)
            CROSS JOIN LATERAL jsonb_array_elements(topic.item -> 'issues') AS issue(item)
            WHERE briefing.user_id = %s AND briefing.briefing_date BETWEEN %s AND %s
        ),
        reason_counts AS (
            SELECT reason AS code, COUNT(*) AS count
            FROM reviews
            WHERE status IN ('edited', 'excluded') AND NULLIF(reason, '') IS NOT NULL
            GROUP BY reason
        )
        SELECT COUNT(*) FILTER (WHERE status IN ('approved', 'edited', 'excluded')) AS total,
               COUNT(*) FILTER (WHERE status = 'approved') AS approved,
               COUNT(*) FILTER (WHERE status = 'edited') AS edited,
               COUNT(*) FILTER (WHERE status = 'excluded') AS excluded,
               COALESCE(
                   (SELECT jsonb_agg(to_jsonb(reason_counts) ORDER BY count DESC, code) FROM reason_counts),
                   '[]'::jsonb
               ) AS reasons
        FROM reviews
        """,
        (user_id, start, end),
    ).fetchone()


@router.get("/me/weekly-report")
def weekly_report(user: Annotated[dict, Depends(current_user)]):
    today = datetime.now(ZoneInfo("Asia/Seoul")).date()
    end = today - timedelta(days=today.weekday() + 1)
    start = end - timedelta(days=6)
    with connect() as connection:
        connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        rows = connection.execute(
            """
            SELECT briefing_date, topics FROM daily_briefings
            WHERE user_id = %s AND briefing_date BETWEEN %s AND %s
            ORDER BY briefing_date
            """,
            (user["id"], start, end),
        ).fetchall()
        metrics = review_metrics(connection, user["id"], start, end)
    return {"start": start, "end": end, "days": len(rows), "topics": aggregate(rows), "review_metrics": metrics}


@router.get("/news-analysis")
def news_analysis():
    with connect() as connection:
        item = connection.execute(
            "SELECT report FROM analysis_weekly ORDER BY week_start DESC LIMIT 1"
        ).fetchone()
    return item["report"] if item else None


@router.get("/news-analysis/interest")
def news_interest(keyword: str):
    report = news_analysis()
    if not report or keyword not in {issue["keyword"] for issue in report["keywords"]}:
        raise HTTPException(404, "No analysis for the keyword")
    payload = request_naver("/search-trend/v1/search", {
        "startDate": report["previous_start"],
        "endDate": report["week_end"],
        "timeUnit": "date",
        "keywordGroups": [{"groupName": keyword, "keywords": [keyword]}],
    })
    results = payload.get("results", [])
    return results[0]["data"] if results else []
