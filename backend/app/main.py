from fastapi import FastAPI

from .routers.account import router as account_router
from .routers.articles import router as articles_router
from .routers.search import router as search_router

from .routers.weekly import router as weekly_router

app = FastAPI(title="Dev Trend Briefing")
app.include_router(articles_router)
app.include_router(search_router)
app.include_router(account_router)
app.include_router(weekly_router)
