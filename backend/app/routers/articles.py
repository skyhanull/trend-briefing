from fastapi import APIRouter, HTTPException

from ..briefings import BriefingFailed, BriefingUnavailable, generate_briefing, save_briefing, source_text
from ..database import connect
from ..schemas import ArticleBriefing, ArticleDetail, ArticleSummary

router = APIRouter()


@router.get("/articles", response_model=list[ArticleSummary])
def list_articles():
    with connect() as connection:
        return connection.execute(
            """
            SELECT id, title, url, source, published_at
            FROM articles
            ORDER BY published_at DESC NULLS LAST, id DESC
            """
        ).fetchall()


@router.get("/articles/{article_id}", response_model=ArticleDetail)
def get_article(article_id: int):
    with connect() as connection:
        article = connection.execute(
            """
            SELECT articles.*, (
                SELECT row_to_json(article_briefings)
                FROM article_briefings WHERE article_id = articles.id
            ) AS briefing
            FROM articles
            WHERE id = %s
            """,
            (article_id,),
        ).fetchone()

    if article is None:
        raise HTTPException(status_code=404, detail="Article not found")

    return article


@router.post("/articles/{article_id}/briefing", response_model=ArticleBriefing)
def create_article_briefing(article_id: int):
    article = get_article(article_id)
    if article["briefing"] is not None:
        return article["briefing"]

    excerpt = source_text(article["content"])
    if not excerpt:
        raise HTTPException(status_code=422, detail="Article has no RSS excerpt")

    try:
        briefing = generate_briefing(article["title"], excerpt)
    except BriefingUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except BriefingFailed as error:
        raise HTTPException(status_code=502, detail=str(error)) from error

    return save_briefing(article_id, briefing)
