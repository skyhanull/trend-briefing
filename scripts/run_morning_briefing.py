import json
import os
import subprocess
from copy import deepcopy
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from generate_briefing import generate


def run_backend(module, *args, data=None):
    return subprocess.run(
        ["docker", "exec", "-i", os.environ.get("BRIEFING_API_CONTAINER", "dev-trend-briefing-api-1"),
         "python", "-m", module, *args],
        input=data,
        text=True,
        stdout=subprocess.PIPE,
        timeout=300,
    )


def read_source(article):
    query = urlencode({"url": article["url"], "include_context": "true"})
    try:
        with urlopen(f"http://127.0.0.1:8000/search/naver/preview?{query}", timeout=8) as res:
            preview = json.load(res) or {}
    except (URLError, TimeoutError, ValueError):
        preview = {}
    context = preview.get("context")
    excerpt = (context or article["description"]).strip()
    return excerpt, bool(context)


def summarize(articles):
    sources = []
    for article in articles:
        excerpt, original = read_source(article)
        if excerpt:
            sources.append((article, excerpt[:2000], original))
    if not sources:
        return None
    result = generate({
        "sources": [{"title": article["title"], "excerpt": excerpt} for article, excerpt, _ in sources],
    })
    evidence = " ".join(result.get("evidence", "").split())
    if not evidence or not any(evidence in " ".join(excerpt.split()) for _, excerpt, _ in sources):
        return None
    count_original = sum(original for _, _, original in sources)
    return {
        **result,
        "source": "original" if count_original == len(sources) else "mixed" if count_original else "description",
        "source_urls": [article["url"] for article, _, _ in sources],
    }


def main():
    rankings = run_backend("app.morning_briefings")
    print(rankings.stdout, end="")
    rows = run_backend("app.morning_summary", "read")
    rows.check_returncode()
    cached = {}
    for row in json.loads(rows.stdout):
        previous = deepcopy(row["topics"])
        for topic in row["topics"]:
            for issue in topic["issues"]:
                if issue.get("ai_summary", {}).get("source_urls") or not issue["articles"]:
                    continue
                articles = list({article["url"]: article for article in issue["articles"]}.values())[:3]
                urls = tuple(article["url"] for article in articles)
                if urls not in cached:
                    try:
                        cached[urls] = summarize(articles)
                    except (SystemExit, OSError, subprocess.TimeoutExpired) as error:
                        raise SystemExit(f"Rankings kept. AI summaries paused: {error}") from None
                if cached[urls]:
                    issue["ai_summary"] = cached[urls]
                if row["topics"] != previous:
                    update = {**row, "previous": previous}
                    saved = run_backend("app.morning_summary", "save", data=json.dumps([update]))
                    saved.check_returncode()
                    previous = deepcopy(row["topics"])
    rankings.check_returncode()


if __name__ == "__main__":
    main()
