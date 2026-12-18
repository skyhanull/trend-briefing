from html.parser import HTMLParser
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

# Only public publishers with known article markup. Links elsewhere open at the source.
PUBLISHERS = {
    "n.news.naver.com": "/mnews/article/",
    "www.yna.co.kr": "/view/",
    "www.etnews.com": "/",
    "blog.python.org": "/",
    "developer.chrome.com": "/blog/",
}


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class ArticleParagraphs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.body = []
        self.paragraph = []
        self.sections = []
        self.reading = False

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag in ("article", "main") or attributes.get("id") == "dic_area":
            self.sections.append(tag)
        if tag == "p" and self.sections:
            self.reading = True
            self.paragraph.clear()

    def handle_data(self, data):
        if self.reading:
            self.paragraph.append(data)

    def handle_endtag(self, tag):
        if tag == "p" and self.reading:
            self.reading = False
            paragraph = " ".join("".join(self.paragraph).split())
            if len(paragraph) >= 45:
                self.body.append(paragraph)
        if self.sections and tag == self.sections[-1]:
            self.sections.pop()


def preview_article(url: str, include_context: bool = False) -> dict | None:
    try:
        parsed = urlsplit(url)
        prefix = PUBLISHERS.get(parsed.netloc)
        if parsed.scheme != "https" or not prefix or not parsed.path.startswith(prefix):
            return None
        opener = build_opener(ProxyHandler({}), NoRedirects())
        with opener.open(Request(url, headers={"Accept": "text/html"}), timeout=4) as response:
            if response.headers.get_content_type() != "text/html":
                return None
            data = response.read(1_000_001)
            if len(data) > 1_000_000:
                return None
            encoding = response.headers.get_content_charset() or "utf-8"
        parser = ArticleParagraphs()
        parser.feed(data.decode(encoding, errors="replace"))
    except (URLError, OSError, ValueError, LookupError):
        return None
    if not parser.body:
        return None
    excerpt = parser.body[0]
    preview = {"summary": excerpt[:240] + ("…" if len(excerpt) > 240 else ""), "source": "original"}
    if include_context:
        preview["context"] = " ".join(parser.body)[:6000]
    return preview
