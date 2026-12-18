import json
import os
import re
from datetime import date, datetime, timedelta
from email.utils import parsedate_to_datetime
from html import unescape
from typing import Annotated, Literal
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from ..article_preview import preview_article

router = APIRouter()
NAVER_API_HUB = "https://naverapihub.apigw.ntruss.com"


class NaverSearchItem(BaseModel):
    title: str
    description: str
    url: str
    published_on: str | None


class NaverSearchResults(BaseModel):
    query: str
    items: list[NaverSearchItem]


def plain_text(value: str) -> str:
    return unescape(re.sub(r"<[^>]+>", "", value)).strip()


def parse_date(item: dict, kind: str) -> str | None:
    try:
        if kind == "blog":
            return datetime.strptime(item.get("postdate", ""), "%Y%m%d").date().isoformat()
        return parsedate_to_datetime(item.get("pubDate", "")).date().isoformat()
    except (ValueError, OverflowError):
        return None


@router.get("/search/naver", response_model=NaverSearchResults)
def search_naver(
    q: Annotated[str, Query(min_length=1, max_length=100)],
    kind: Literal["news", "blog"] = "news",
    sort: Literal["date", "sim"] = "date",
    limit: Annotated[int, Query(ge=1, le=20)] = 10,
):
    query = q.strip()
    if not query:
        raise HTTPException(status_code=422, detail="Enter a search keyword")

    params = urlencode({"query": query, "display": limit, "sort": sort, "format": "json"})
    payload = request_naver(f"/search/v1/{kind}?{params}")

    items = []
    for item in payload.get("items", []):
        url = item.get("originallink") or item.get("link") or ""
        if urlsplit(url).scheme not in ("http", "https"):
            continue
        items.append(
            NaverSearchItem(
                title=plain_text(item.get("title") or ""),
                description=plain_text(item.get("description") or ""),
                url=url,
                published_on=parse_date(item, kind),
            )
        )
    return NaverSearchResults(query=query, items=items)



def request_naver(path: str, body: dict | None = None) -> dict:
    client_id = os.environ.get("NCP_API_KEY_ID")
    client_secret = os.environ.get("NCP_API_KEY")
    if not client_id or not client_secret:
        raise HTTPException(status_code=503, detail="Configure NCP_API_KEY_ID and NCP_API_KEY")

    request = Request(
        NAVER_API_HUB + path,
        data=json.dumps(body).encode("utf-8") if body is not None else None,
        headers={
            "X-NCP-APIGW-API-KEY-ID": client_id,
            "X-NCP-APIGW-API-KEY": client_secret,
            "Content-Type": "application/json",
        },
    )
    try:
        with urlopen(request, timeout=10) as response:
            payload = json.load(response)
    except HTTPError as error:
        if error.code == 429:
            raise HTTPException(status_code=429, detail="Naver API rate limit reached") from error
        raise HTTPException(status_code=502, detail="Naver API request failed") from error
    except (URLError, TimeoutError, ValueError) as error:
        raise HTTPException(status_code=502, detail="Naver API response unavailable") from error

    if not isinstance(payload, dict):
        raise HTTPException(status_code=502, detail="Unexpected Naver API response")
    return payload


class TrendPoint(BaseModel):
    period: date
    ratio: float


class NaverTrend(BaseModel):
    query: str
    start_date: date
    end_date: date
    points: list[TrendPoint]


@router.get("/search/naver/trends", response_model=NaverTrend)
def naver_trends(
    q: Annotated[str, Query(min_length=1, max_length=100)],
    days: Annotated[int, Query(ge=1, le=365)] = 30,
):
    query = q.strip()
    if not query:
        raise HTTPException(status_code=422, detail="Enter a search keyword")

    end = datetime.now(ZoneInfo("Asia/Seoul")).date() - timedelta(days=1)
    start = end - timedelta(days=days - 1)
    payload = request_naver(
        "/search-trend/v1/search",
        {
            "startDate": start.isoformat(),
            "endDate": end.isoformat(),
            "timeUnit": "date",
            "keywordGroups": [{"groupName": query, "keywords": [query]}],
        },
    )
    results = payload.get("results")
    if not isinstance(results, list):
        raise HTTPException(status_code=502, detail="Unexpected Naver trend response")
    points = results[0]["data"] if results else []
    return NaverTrend(query=query, start_date=start, end_date=end, points=points)


@router.get("/search/naver/preview")
def naver_preview(url: Annotated[str, Query(max_length=2000)], include_context: bool = False):
    return preview_article(url, include_context)
