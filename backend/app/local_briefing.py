import json
import sys

from .briefings import save_briefing, source_text, validate_evidence
from .database import connect
from .routers.articles import get_article
from .schemas import ArticleBriefing, BriefingText


def main():
    action, raw_value = sys.argv[1:]
    if action == "pending":
        with connect() as connection:
            rows = connection.execute(
                """
                SELECT articles.id
                FROM articles
                LEFT JOIN article_briefings ON article_briefings.article_id = articles.id
                WHERE article_briefings.article_id IS NULL AND btrim(articles.content) <> ''
                ORDER BY articles.published_at DESC NULLS LAST, articles.id DESC
                LIMIT %s
                """,
                (int(raw_value),),
            ).fetchall()
        print(json.dumps([row["id"] for row in rows]))
        return

    article_id = int(raw_value)
    article = get_article(article_id)
    if article["briefing"] is not None:
        result = ArticleBriefing.model_validate(article["briefing"])
        print(result.model_dump_json())
        return

    excerpt = source_text(article["content"])
    if not excerpt:
        raise SystemExit("Article has no RSS excerpt")

    if action == "read":
        print(json.dumps({"title": article["title"], "excerpt": excerpt}, ensure_ascii=False))
        return

    if action != "save":
        raise SystemExit("Expected read or save")

    briefing = validate_evidence(BriefingText.model_validate_json(sys.stdin.read()), excerpt)
    saved = ArticleBriefing.model_validate(save_briefing(article_id, briefing))
    print(saved.model_dump_json())


if __name__ == "__main__":
    main()
