from datetime import timedelta as day_delta
from datetime import date, datetime, timezone
from hashlib import scrypt, sha256
from hmac import compare_digest
from secrets import token_bytes, token_urlsafe
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from ..database import connect
from ..topics import TOPICS

router = APIRouter()
bearer = HTTPBearer(auto_error=False)


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=10, max_length=128)


class Interests(BaseModel):
    topics: list[str] = Field(max_length=len(TOPICS))


def password_hash(password: str, salt: bytes) -> bytes:
    return scrypt(password.encode(), salt=salt, n=2**15, r=8, p=3, maxmem=64 * 1024**2)


def issue_session(connection, user_id: int) -> dict:
    token = token_urlsafe(32)
    connection.execute(
        """
        INSERT INTO user_sessions (token_hash, user_id, expires_at)
        VALUES (%s, %s, now() + interval '7 days')
        """,
        (sha256(token.encode()).digest(), user_id),
    )
    return {"access_token": token, "token_type": "bearer"}


def session_token(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]):
    if credentials is None:
        raise HTTPException(401, "Login required", headers={"WWW-Authenticate": "Bearer"})
    return sha256(credentials.credentials.encode()).digest()


def current_user(token_hash: Annotated[bytes, Depends(session_token)]):
    with connect() as connection:
        user = connection.execute(
            """
            SELECT app_users.id, email, interests
            FROM user_sessions JOIN app_users ON app_users.id = user_sessions.user_id
            WHERE token_hash = %s AND expires_at > now()
            """,
            (token_hash,),
        ).fetchone()
    if user is None:
        raise HTTPException(401, "Login required", headers={"WWW-Authenticate": "Bearer"})
    return user


@router.post("/auth/register", status_code=201)
def register(credentials: Credentials):
    salt = token_bytes(16)
    hashed = password_hash(credentials.password, salt)
    try:
        with connect() as connection:
            user = connection.execute(
                """
                INSERT INTO app_users (email, password_hash, password_salt)
                VALUES (%s, %s, %s) RETURNING id
                """,
                (credentials.email.lower(), hashed, salt),
            ).fetchone()
            return issue_session(connection, user["id"])
    except UniqueViolation as error:
        raise HTTPException(409, "Email already registered") from error


@router.post("/auth/login")
def login(credentials: Credentials):
    with connect() as connection:
        user = connection.execute(
            "SELECT id, password_hash, password_salt FROM app_users WHERE email = %s",
            (credentials.email.lower(),),
        ).fetchone()
        salt = user["password_salt"] if user else b"\x00" * 16
        candidate = password_hash(credentials.password, salt)
        if user is None or not compare_digest(candidate, user["password_hash"]):
            raise HTTPException(401, "Invalid email or password")
        return issue_session(connection, user["id"])


@router.post("/auth/logout", status_code=204)
def logout(token_hash: Annotated[bytes, Depends(session_token)]):
    with connect() as connection:
        connection.execute("DELETE FROM user_sessions WHERE token_hash = %s", (token_hash,))


@router.get("/topics")
def list_topics():
    return [{"id": key, "label": topic[0]} for key, topic in TOPICS.items()]


@router.get("/me")
def profile(user: Annotated[dict, Depends(current_user)]):
    return user


@router.put("/me/interests")
def update_interests(interests: Interests, user: Annotated[dict, Depends(current_user)]):
    topics = list(dict.fromkeys(interests.topics))
    if not all(topic in TOPICS for topic in topics):
        raise HTTPException(422, "Unknown interest topic")
    with connect() as connection:
        connection.execute("UPDATE app_users SET interests = %s WHERE id = %s", (topics, user["id"]))
    return {"interests": topics}


@router.get("/me/briefings")
def list_briefings(user: Annotated[dict, Depends(current_user)]):
    with connect() as connection:
        return connection.execute(
            """
            SELECT briefing_date, created_at FROM daily_briefings
            WHERE user_id = %s ORDER BY briefing_date DESC LIMIT 30
            """,
            (user["id"],),
        ).fetchall()


@router.get("/me/briefings/{briefing_date}")
def get_briefing(briefing_date: date, user: Annotated[dict, Depends(current_user)]):
    with connect() as connection:
        briefing = connection.execute(
            """
            SELECT briefing_date, created_at, topics FROM daily_briefings
            WHERE user_id = %s AND briefing_date = %s
            """,
            (user["id"], briefing_date),
        ).fetchone()
        if briefing is None:
            raise HTTPException(404, "Briefing not found")
        yesterday = connection.execute(
            "SELECT topics FROM daily_briefings WHERE user_id = %s AND briefing_date = %s",
            (user["id"], briefing_date - day_delta(days=1)),
        ).fetchone()
        if yesterday:
            compare_topics(briefing["topics"], yesterday["topics"])
    return briefing


def compare_topics(topics, yesterday_topics):
    previous_topics = {topic["id"]: topic["issues"] for topic in yesterday_topics}
    for topic in topics:
        if topic["id"] not in previous_topics:
            continue
        previous = previous_topics[topic["id"]]
        ranks = {issue["keyword"]: issue["rank"] for issue in previous}
        urls = {article["url"] for issue in previous for article in issue["articles"]}
        for issue in topic["issues"]:
            issue["change"] = {
                "previous_rank": ranks.get(issue["keyword"]),
                "new_articles": len({article["url"] for article in issue["articles"]} - urls),
            }


ReviewReason = Literal["insufficient_evidence", "factual_error", "duplicate", "low_relevance"]


class IssueReview(BaseModel):
    topic: str = Field(max_length=80)
    keyword: str = Field(max_length=120)
    status: Literal["approved", "edited", "excluded"]
    summary: str = Field(default="", max_length=2000)
    reason_code: ReviewReason | None = None
    reason: str = Field(default="", max_length=500)


@router.put("/me/briefings/{briefing_date}/review")
def save_review(briefing_date: date, review: IssueReview, user: Annotated[dict, Depends(current_user)]):
    summary, reason = review.summary.strip(), review.reason.strip()
    if review.status == "edited" and not summary:
        raise HTTPException(422, "수정한 요약을 입력해 주세요.")
    if review.status != "approved" and not (review.reason_code or reason):
        raise HTTPException(422, "수정 또는 제외 이유를 입력해 주세요.")

    with connect() as connection:
        briefing = connection.execute(
            "SELECT topics FROM daily_briefings WHERE user_id = %s AND briefing_date = %s FOR UPDATE",
            (user["id"], briefing_date),
        ).fetchone()
        issues = next((topic["issues"] for topic in briefing["topics"] if topic["id"] == review.topic), []) if briefing else []
        issue = next((item for item in issues if item["keyword"] == review.keyword), None)
        if issue is None:
            raise HTTPException(404, "Issue not found")
        if review.status == "approved" and not issue.get("ai_summary"):
            raise HTTPException(422, "요약이 준비되면 승인할 수 있어요.")
        record = {
            "status": review.status,
            "summary": summary if review.status == "edited" else "",
            "reason_code": review.reason_code if review.status != "approved" else None,
            "reason": reason if review.status != "approved" else "",
            "reviewed_at": datetime.now(timezone.utc).isoformat(),
        }
        issue["review"] = record
        connection.execute(
            "UPDATE daily_briefings SET topics = %s WHERE user_id = %s AND briefing_date = %s",
            (Jsonb(briefing["topics"]), user["id"], briefing_date),
        )
    return record
