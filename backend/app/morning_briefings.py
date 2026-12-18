from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from psycopg.types.json import Jsonb

from .database import connect
from .routers.search import request_naver, search_naver
from .topics import TOPICS


def build_topic(topic_id, end_date):
    label, keywords = TOPICS[topic_id]
    trend = request_naver(
        "/search-trend/v1/search",
        {
            "startDate": (end_date - timedelta(days=6)).isoformat(),
            "endDate": end_date.isoformat(),
            "timeUnit": "date",
            "keywordGroups": [{"groupName": word, "keywords": [word]} for word in keywords],
        },
    )
    scores = [
        (group["title"], sum(point["ratio"] for point in group["data"]) / 7)
        for group in trend["results"]
        if group["title"] in keywords and group["data"]
    ]
    issues = []
    for rank, (keyword, score) in enumerate(sorted(scores, key=lambda pair: -pair[1])[:3], 1):
        results = search_naver(keyword, kind="news", sort="sim", limit=3)
        issues.append({
            "rank": rank,
            "keyword": keyword,
            "interest_score": round(score, 2),
            "articles": [item.model_dump() for item in results.items],
        })
    return {"id": topic_id, "label": label, "issues": issues}


def main():
    today = datetime.now(ZoneInfo("Asia/Seoul")).date()
    with connect() as connection:
        users = connection.execute(
            """
            SELECT id, interests FROM app_users
            WHERE cardinality(interests) > 0 AND NOT EXISTS (
                SELECT 1 FROM daily_briefings WHERE user_id = app_users.id AND briefing_date = %s
            )
            """,
            (today,),
        ).fetchall()

    topics = {}
    failures = set()
    for topic_id in dict.fromkeys(topic for user in users for topic in user["interests"]):
        try:
            topics[topic_id] = build_topic(topic_id, today - timedelta(days=1))
        except Exception as error:
            print(f"{topic_id}: {type(error).__name__}")
            failures.add(topic_id)

    with connect() as connection:
        stored = 0
        for user in users:
            if failures.intersection(user["interests"]):
                continue
            result = connection.execute(
                """
                INSERT INTO daily_briefings (user_id, briefing_date, topics)
                VALUES (%s, %s, %s) ON CONFLICT (user_id, briefing_date) DO NOTHING
                """,
                (user["id"], today, Jsonb([topics[topic] for topic in user["interests"]])),
            )
            stored += result.rowcount
    print(f"{today}: stored {stored} personalized briefings")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
