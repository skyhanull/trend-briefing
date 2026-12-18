from datetime import datetime

from pydantic import BaseModel, Field


class ArticleSummary(BaseModel):
    id: int
    title: str
    url: str
    source: str
    published_at: datetime | None


class BriefingText(BaseModel):
    summary: str = Field(min_length=1)
    why_read: str = Field(min_length=1)
    evidence: str = Field(min_length=1)


class ArticleBriefing(BriefingText):
    created_at: datetime


class ArticleDetail(ArticleSummary):
    content: str
    briefing: ArticleBriefing | None
