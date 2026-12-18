"use client";

import { NewsTrends } from "./news-trends";
import { Drawer, LoginRequiredModal } from "./components/ui/overlay";
import { ToastProvider, useToast } from "./components/ui/toast";

import { useEffect, useRef, useState, type FormEvent } from "react";

type Topic = { id: string; label: string };
type User = { email: string; interests: string[] };
type Article = { id: number; title: string; url: string; source: string; published_at: string | null };
type Detail = Article & { content: string; briefing: { summary: string; why_read: string; evidence: string } | null };
type Result = { title: string; description: string; url: string; published_on: string | null };
const reviewReasons = {
  insufficient_evidence: "근거 부족",
  factual_error: "사실 오류",
  duplicate: "중복",
  low_relevance: "관련도 낮음",
};
type ReviewReason = keyof typeof reviewReasons;
type Review = { reason_code?: ReviewReason | null; status: "approved" | "edited" | "excluded"; summary: string; reason: string };
type AiSummary = { evidence?: string; summary: string; why_read: string; source: string; source_urls?: string[] };
type Issue = { review?: Review; ai_summary?: AiSummary; change?: { previous_rank: number | null; new_articles: number }; rank: number; keyword: string; interest_score: number; articles: Result[] };
type Morning = { briefing_date: string; topics: (Topic & { issues: Issue[] })[] };
type History = Pick<Morning, "briefing_date">;
type Trend = { points: { period: string; ratio: number }[] };
type Tab = "home" | "search" | "profile";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/briefing/${path}`, init);
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const messages: Record<number, string> = {
      401: "로그인 정보가 올바르지 않거나 세션이 만료됐어요.",
      404: "아직 저장된 내용이 없어요.",
      409: "이미 가입한 이메일이에요.",
      422: "입력한 내용을 다시 확인해 주세요.",
    };
    throw new Error(messages[response.status] ?? (typeof error.detail === "string" ? error.detail : "요청을 처리하지 못했어요."));
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long", timeZone: "Asia/Seoul" })
    .format(new Date(value.length === 10 ? `${value}T00:00:00+09:00` : value));
}

function ArticlePreview({ item }: { item: Result }) {
  const [summary, setSummary] = useState<{ text: string; original: boolean }>();
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const preview = await request<{ summary: string } | null>(
        `search/naver/preview?url=${encodeURIComponent(item.url)}`,
      );
      setSummary({ text: preview?.summary || item.description, original: Boolean(preview) });
    } catch {
      setSummary({ text: item.description, original: false });
    } finally {
      setLoading(false);
    }
  }

  return summary ? (
    <div className="preview" aria-live="polite">
      <small>{summary.original ? "원문 핵심 발췌" : "검색 설명 기반"}</small>
      <p>{summary.text || "표시할 설명이 없어요. 원문 링크에서 확인해 주세요."}</p>
    </div>
  ) : <button type="button" className="text-button" disabled={loading} onClick={load}>
    {loading ? "원문 확인 중…" : "짧게 보기"}
  </button>;
}

function ArticleAiSummary({ item }: { item: Pick<Result, "title" | "url" | "description"> }) {
  const [result, setResult] = useState<AiSummary>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function summarize() {
    setError("");
    setLoading(true);
    try {
      setResult(await request("ai-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      }));
    } catch (error) {
      setError(error instanceof Error ? error.message : "AI 요약을 불러오지 못했어요.");
    } finally {
      setLoading(false);
    }
  }

  return <div>
    {result ? <div className="preview" aria-live="polite">
      <small>AI 요약 · {result.source === "original" ? "원문 기반" : "검색 설명 기반"}</small>
      <p>{result.summary}</p>
      <p><strong>읽어볼 이유</strong> {result.why_read}</p>
    </div> : <button type="button" className="text-button" onClick={summarize} disabled={loading}>
      {loading ? "AI가 요약 중…" : "AI 요약 보기"}
    </button>}
    {error && <p role="alert" className="muted">{error}</p>}
  </div>;
}

function Results({ items }: { items: Result[] }) {
  if (!items.length) return <p className="muted">검색 결과가 없어요.</p>;
  return <ul className="result-list">{items.map((item) => (
    <li key={item.url}>
      <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
      <p>{item.description}</p>
      {item.published_on && <small>{item.published_on}</small>}
      <ArticlePreview item={item} />
      <ArticleAiSummary item={item} />
    </li>
  ))}</ul>;
}

const reviewLabels = { approved: "승인", edited: "수정 확정", excluded: "제외" };

function ReviewCard({ issue, topic, date, onSaved }: { issue: Issue; topic: string; date: string; onSaved: (review: Review) => void }) {
  const review = issue.review;
  const [summary, setSummary] = useState(issue.review?.summary || issue.ai_summary?.summary || "");
  const [reasonCode, setReasonCode] = useState<ReviewReason | "">(issue.review?.reason_code ?? "");
  const [reason, setReason] = useState(issue.review?.reason ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const flags = [
    !issue.ai_summary && "검증된 AI 요약 없음",
    issue.ai_summary && !issue.ai_summary.evidence && "근거 문장 없음",
    issue.ai_summary && issue.ai_summary.source !== "original" && "일부 또는 전체 원문 미확보",
    (issue.ai_summary?.source_urls?.length ?? 0) < 2 && "기사 교차 확인 필요",
  ].filter(Boolean);

  async function save(status: Review["status"]) {
    setPending(true);
    setError("");
    try {
      onSaved(await request<Review>(`me/briefings/${date}/review`, {
        method: "PUT",
        body: JSON.stringify({ topic, keyword: issue.keyword, status, summary, reason_code: reasonCode || null, reason }),
      }));
    } catch (error) {
      setError(error instanceof Error ? error.message : "검토를 저장하지 못했어요.");
    } finally {
      setPending(false);
    }
  }

  return <details className="preview review-card">
    <summary>브리핑 검토 · {review ? reviewLabels[review.status] : flags.length ? "검토 필요" : "검토 대기"}</summary>
    {flags.length > 0 && <ul>{flags.map((flag) => <li key={String(flag)}>{flag}</li>)}</ul>}
    {issue.ai_summary?.evidence && <blockquote>근거 문장 · {issue.ai_summary.evidence}</blockquote>}
    {issue.articles.length > 0 && <ul>{issue.articles.map((article) => (
      <li key={article.url}><a className="issue-link" href={article.url} target="_blank" rel="noreferrer">{article.title} ↗</a></li>
    ))}</ul>}
    <label>수정 요약<textarea value={summary} maxLength={2000} onChange={(event) => setSummary(event.target.value)} /></label>
    <label>수정·제외 사유<select value={reasonCode} onChange={(event) => setReasonCode(event.target.value as ReviewReason | "")}>
      <option value="">사유 선택</option>
      {Object.entries(reviewReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <label>추가 메모 (선택)<input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} /></label>
    <div className="filters">
      <button type="button" disabled={pending || !issue.ai_summary} onClick={() => void save("approved")}>승인</button>
      <button type="button" disabled={pending || !summary.trim() || !reasonCode} onClick={() => void save("edited")}>수정 확정</button>
      <button type="button" disabled={pending || !reasonCode} onClick={() => void save("excluded")}>제외</button>
    </div>
    {review && <p role="status">저장됨 · {reviewLabels[review.status]}{review.reason_code && ` · ${reviewReasons[review.reason_code]}`}{review.reason && ` · ${review.reason}`}</p>}
    {error && <p role="alert">{error}</p>}
  </details>;
}

function MorningSections({ briefing }: { briefing: Morning }) {
  const [reviews, setReviews] = useState<Record<string, Review>>({});
  return <div className="topic-sections">{briefing.topics.map((topic) => (
    <section key={topic.id} className="panel">
      <h3>{topic.label}</h3>
      {topic.issues.length === 0 && <p className="muted">이 주제의 검색 관심도 데이터가 없어요.</p>}
      {[...topic.issues].sort((first, second) => first.rank - second.rank).slice(0, 3).map((original) => {
        const key = JSON.stringify([briefing.briefing_date, topic.id, original.keyword]);
        const issue = { ...original, review: reviews[key] ?? original.review };
        const [lead, ...related] = issue.articles;
        return (
          <article className="issue" key={issue.keyword}>
            <header className="issue-heading">
              <h4><span className="rank">{issue.rank}위</span> {issue.keyword}</h4>
              <small>검색 관심도 {issue.interest_score}</small>
            </header>
            {issue.change && <p className="muted">
              {issue.change.previous_rank === null ? "TOP 3 신규 진입" :
                issue.change.previous_rank === issue.rank ? "어제와 같은 순위" :
                `어제 ${issue.change.previous_rank}위 → 오늘 ${issue.rank}위`}
              {" · "}어제 브리핑에 없던 기사 {issue.change.new_articles}건
            </p>}
            {issue.review?.status === "excluded" ? <p className="muted">이 이슈는 검토 후 제외됐어요.</p> :
            issue.review?.status === "edited" ? <div className="preview"><small>검토 후 확정한 요약</small><p>{issue.review.summary}</p></div> :
            lead ? <>
              <p className="issue-label">무슨 일이 있었나요?</p>
              <p className="issue-story">{lead.title}</p>
              {issue.ai_summary ? <div className="preview">
                <small>{(issue.ai_summary.source_urls?.length ?? 0) > 1 ? `기사 ${issue.ai_summary.source_urls?.length}건 종합 요약` : "AI 요약"} · {issue.ai_summary.source === "original" ? "원문 기반" : issue.ai_summary.source === "mixed" ? "원문·검색 설명 기반" : "검색 설명 기반"}</small>
                <p>{issue.ai_summary.summary}</p>
                <p><strong>읽어볼 이유</strong> {issue.ai_summary.why_read}</p>
                {issue.ai_summary.source_urls?.length ? <ul>{issue.ai_summary.source_urls.map((url) => (
                  <li key={url}><a className="issue-link" href={url} target="_blank" rel="noreferrer">{issue.articles.find((article) => article.url === url)?.title ?? "출처 기사"} ↗</a></li>
                ))}</ul> : null}
              </div> : lead.description && <p className="muted">{lead.description}</p>}
            </> : <p className="muted">연결된 뉴스가 없어요.</p>}
            <p className="issue-label">왜 살펴볼 만한가요?</p>
            <p className="muted">이 주제에서 최근 7일간 평균 검색 관심도가 {issue.rank}위였어요.</p>
            {lead && issue.review?.status !== "excluded" && <div><a className="issue-link" href={lead.url} target="_blank" rel="noreferrer">원문 읽기 ↗</a>{" "}<ArticlePreview key={lead.url} item={lead} />{!issue.ai_summary && <ArticleAiSummary key={`ai-${lead.url}`} item={lead} />}</div>}
            {related.length > 0 && issue.review?.status !== "excluded" && <details className="issue-related">
              <summary>관련 기사 {related.length}건</summary>
              <Results items={related} />
            </details>}
            <ReviewCard key={key} issue={issue} topic={topic.id} date={briefing.briefing_date} onSaved={(review) => setReviews((saved) => ({ ...saved, [key]: review }))} />
          </article>
        );
      })}
    </section>
  ))}</div>;
}

type WeeklyReport = {
  start: string;
  end: string;
  days: number;
  review_metrics: { total: number; approved: number; edited: number; excluded: number; reasons: { code: ReviewReason; count: number }[] };
  topics: (Topic & { issues: {
    keyword: string; appearances: number; first_date: string; last_date: string;
    first_rank: number; last_rank: number; reviewed_summary?: string;
    article_count: number; articles: Result[];
  }[] })[];
};

function WeeklyReportPanel() {
  const [report, setReport] = useState<WeeklyReport>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [ai, setAi] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const [aiError, setAiError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    setAi("");
    setAiError("");
    try { setReport(await request<WeeklyReport>("me/weekly-report")); }
    catch { setError("지난주 리포트를 불러오지 못했어요."); }
    finally { setLoading(false); }
  }

  async function summarize() {
    setSummarizing(true);
    setAiError("");
    try {
      const result = await request<{ summary: string }>("weekly-summary", { method: "POST" });
      setAi(result.summary);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "AI 요약을 만들지 못했어요.");
    } finally { setSummarizing(false); }
  }

  return <section className="panel settings">
    <h2>지난주 리포트</h2>
    <button type="button" className="button" onClick={load} disabled={loading || summarizing}>{loading ? "집계 중…" : report ? "다시 집계" : "지난주 리포트 보기"}</button>
    {error && <p role="alert">{error}</p>}
    {report && <>
      <p className="muted">{dateLabel(report.start)} ~ {dateLabel(report.end)} · 브리핑 {report.days}일</p>
      <section className="preview">
        <h3>주간 검토 현황</h3>
        <p>검토 {report.review_metrics.total}건 · 승인 {report.review_metrics.approved}건 · 수정 {report.review_metrics.edited}건 · 제외 {report.review_metrics.excluded}건</p>
        {report.review_metrics.reasons.length > 0 && <p className="muted">가장 많이 나온 사유 · {report.review_metrics.reasons
          .filter((reason) => reason.count === report.review_metrics.reasons[0].count)
          .map((reason) => `${reviewReasons[reason.code]} ${reason.count}건`).join(", ")}</p>}
      </section>
      {!report.topics.length && <p className="muted">지난주에 리포트로 보여줄 이슈가 없어요.</p>}
      {!!report.topics.length && <button type="button" className="button" onClick={summarize} disabled={summarizing}>{summarizing ? "AI 요약 중…" : "한 주의 변화 AI 요약"}</button>}
      {ai && <div className="preview"><strong>한 주의 변화</strong><p>{ai}</p></div>}
      {aiError && <p role="alert">{aiError}</p>}
      {report.topics.map((topic) => <section key={topic.id} className="preview">
        <h3>{topic.label}</h3>
        {topic.issues.map((issue) => <article key={issue.keyword} className="issue">
          <h4>{issue.keyword}</h4>
          <p>TOP 3에 {issue.appearances}일 등장 · 기사 {issue.article_count}건</p>
          <p className="muted">{dateLabel(issue.first_date)} {issue.first_rank}위{issue.first_date !== issue.last_date && ` → ${dateLabel(issue.last_date)} ${issue.last_rank}위`}</p>
          {issue.reviewed_summary && <p>검토 확정 · {issue.reviewed_summary}</p>}
          {!!issue.articles.length && <details><summary>출처 기사 {issue.articles.length}건</summary><Results items={issue.articles} /></details>}
        </article>)}
      </section>)}
    </>}
  </section>;
}

export default function BriefingApp() {
  return <ToastProvider><BriefingScreen /></ToastProvider>;
}

const NAV_ICON: Record<Tab, string> = {
  home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4.3-4.3",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0",
};
const GEAR = "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z";
const Icon = ({ d, size = 18 }: { d: string; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

function BriefingScreen() {
  const toast = useToast();
  const searchInput = useRef<HTMLInputElement>(null);
  const [loginFor, setLoginFor] = useState("");
  const [today, setToday] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [user, setUser] = useState<User | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [history, setHistory] = useState<History[]>([]);
  const [briefing, setBriefing] = useState<Morning | null>(null);
  const [historic, setHistoric] = useState<Morning | null>(null);
  const [feedError, setFeedError] = useState("");
  const [accountError, setAccountError] = useState("");
  const [busy, setBusy] = useState(false);
  const [register, setRegister] = useState(false);
  const [notice, setNotice] = useState("");
  const [source, setSource] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"sim" | "date">("sim");
  const [days, setDays] = useState(30);
  const [searched, setSearched] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<{ news?: Result[]; blog?: Result[]; trend?: Trend }>({});

  useEffect(() => {
    let active = true;
    setToday(dateLabel(new Date().toISOString()));
    void request<Article[]>("articles").then((data) => { if (active) setArticles(data); })
      .catch(() => { if (active) setFeedError("수집한 글을 불러오지 못했어요."); });
    void request<Topic[]>("topics").then((data) => { if (active) setTopics(data); }).catch(() => {});
    void request<User>("me").then((data) => {
      if (active) { setUser(data); setSelected(data.interests); }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void request<History[]>("me/briefings").then(async (data) => {
      if (!active) return;
      setHistory(data);
      if (data.length) {
        const latest = await request<Morning>(`me/briefings/${data[0].briefing_date}`);
        if (active) setBriefing(latest);
      }
    }).catch(() => { if (active) setAccountError("브리핑 이력을 불러오지 못했어요."); });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); searchInput.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /** 로그인 전에 개인 기능을 누르면 페이지를 바꾸지 않고 모달을 띄움 */
  function requireLogin(feature: string, run: () => void) {
    if (user) run(); else setLoginFor(feature);
  }

  function navigate(next: Tab) {
    setTab(next); setDetail(null); setNotice(""); setAccountError("");
  }

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true); setAccountError("");
    try {
      await request(`auth/${register ? "register" : "login"}`, {
        method: "POST", body: JSON.stringify({ email: fields.get("email"), password: fields.get("password") }),
      });
      const profile = await request<User>("me");
      setUser(profile); setSelected(profile.interests);
      if (profile.interests.length) navigate("home");
    } catch (error) { setAccountError((error as Error).message); }
    finally { setBusy(false); }
  }

  async function saveTopics() {
    setBusy(true); setAccountError(""); setNotice("");
    try {
      const data = await request<{ interests: string[] }>("me/interests", {
        method: "PUT", body: JSON.stringify({ topics: selected }),
      });
      setUser((current) => current ? { ...current, interests: data.interests } : current);
      toast({ kind: "success", message: "관심 주제를 저장했어요 · 내일 브리핑부터 반영돼요" });
    } catch (error) { setAccountError((error as Error).message); }
    finally { setBusy(false); }
  }

  async function signOut() {
    try {
      await request("auth/logout", { method: "POST" });
      setUser(null); setSelected([]); setBriefing(null); setHistoric(null); setHistory([]);
      navigate("home");
    } catch (error) { setAccountError((error as Error).message); }
  }

  async function openArticle(article: Article) {
    try { setDetail(await request<Detail>(`articles/${article.id}`)); setFeedError(""); }
    catch { setFeedError("글 상세를 불러오지 못했어요."); }
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runSearch(query);
  }

  async function runSearch(raw: string) {
    const keyword = raw.trim();
    if (!keyword) return;
    setSearching(true); setSearched(keyword);
    const value = encodeURIComponent(keyword);
    const [news, blog, trend] = await Promise.allSettled([
      request<{ items: Result[] }>(`search/naver?q=${value}&kind=news&sort=${sort}`),
      request<{ items: Result[] }>(`search/naver?q=${value}&kind=blog&sort=${sort}`),
      request<Trend>(`search/naver/trends?q=${value}&days=${days}`),
    ]);
    setSearchResult({
      news: news.status === "fulfilled" ? news.value.items : undefined,
      blog: blog.status === "fulfilled" ? blog.value.items : undefined,
      trend: trend.status === "fulfilled" ? trend.value : undefined,
    });
    setSearching(false);
  }

  const sources = [...new Set(articles.map((article) => article.source))];
  const visible = articles.filter((article) => !source || article.source === source);
  const items = [{ id: "home", label: "오늘의 브리핑" }, { id: "search", label: "트렌드 검색" }] as const;

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <button className="brand" onClick={() => navigate("home")}>
          <span className="brand-mark" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"><path d="M4 17h16M7 17a5 5 0 0 1 10 0M12 7V5M6.3 9.3 5 8M17.7 9.3 19 8" /></svg></span>
          모닝 브리핑
        </button>
        <nav aria-label="주 메뉴">
          {items.map((item) => <button key={item.id} className={tab === item.id ? "nav-item active" : "nav-item"} aria-current={tab === item.id ? "page" : undefined} onClick={() => navigate(item.id)}>
            <Icon d={NAV_ICON[item.id]} />{item.label}
          </button>)}
        </nav>
        {user ? <button type="button" className="profile-block" onClick={() => navigate("profile")} aria-label="내 프로필 · 설정">
          <span className="avatar" aria-hidden="true">{user.email[0]?.toUpperCase()}</span>
          <span style={{ minWidth: 0 }}><span style={{ display: "block", fontWeight: 700, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis" }}>{user.email.split("@")[0]}</span><small>내 프로필</small></span>
          <span className="gear"><Icon d={GEAR} size={16} /></span>
        </button> : <div className="profile-block" style={{ flexDirection: "column", alignItems: "stretch", background: "var(--color-chip-light)", gap: 8 }}>
          <strong style={{ fontSize: 14 }}>내 관심 분야로<br />매일 아침 브리핑 보기</strong>
          <button type="button" className="button primary" onClick={() => { setRegister(true); navigate("profile"); }}>무료로 시작하기</button>
          <button type="button" className="text-button" style={{ justifySelf: "center", fontSize: 12 }} onClick={() => { setRegister(false); navigate("profile"); }}>이미 계정이 있어요 · 로그인</button>
        </div>}
      </aside>
      <main className="main-area">
        <header className="topbar">
          <form className="topbar-search" role="search" onSubmit={(event) => { event.preventDefault(); navigate("search"); void runSearch(query); }}>
            <Icon d={NAV_ICON.search} size={16} />
            <input ref={searchInput} aria-label="키워드, 분야, 기사 검색" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="키워드, 분야, 기사 검색" />
            <span className="kbd">⌘K</span>
          </form>
          <span className="spacer" />
          {user ? <span className="button small" style={{ cursor: "default" }}>매일 07:00 업데이트</span> : <>
            <button type="button" className="text-button" onClick={() => { setRegister(false); navigate("profile"); }}>로그인</button>
            <button type="button" className="button primary small" onClick={() => { setRegister(true); navigate("profile"); }}>무료로 시작하기</button>
          </>}
        </header>
        <div className="content">
          {tab === "home" && <>
            <section className="heading briefing-hero">
              <div>
                {today && <p className="date">{today}</p>}
                <h1>{user ? "오늘의 브리핑" : "오늘의 트렌드"}</h1>
                <p>{user ? "관심 주제의 이슈와 최신 글을 한눈에 살펴보세요." : "모두에게 같은 화면이에요. 로그인하면 내 관심 분야로 바뀌어요."}</p>
                {!briefing && <button type="button" className="button soft hero-action" onClick={() => requireLogin("관심 주제 선택", () => navigate("profile"))}>
                  {user?.interests.length ? "내 브리핑 기록" : "관심 주제 선택"}
                </button>}
              </div>
              {articles.length > 0 && <dl className="hero-stats">
                <div><dt>수집한 개발 글</dt><dd>{articles.length}<span>건</span></dd></div>
                <div><dt>수집 출처</dt><dd>{sources.length}<span>곳</span></dd></div>
              </dl>}
            </section>
            {briefing && <section className="morning" aria-label="맞춤 이슈">
              <div className="section-title">
                <h2>{dateLabel(briefing.briefing_date) === today ? "오늘의 이슈 TOP 3" : "최근 브리핑 TOP 3"}</h2>
                <span>{dateLabel(briefing.briefing_date)}</span>
              </div>
              <MorningSections briefing={briefing} />
            </section>}
            <div className="home-grid">
              <section className="feed" aria-label="개발 글">
                <div className="section-title feed-title"><h2>최신 글</h2><span>{visible.length}개</span></div>
                {feedError && <p role="alert" className="muted">{feedError}</p>}
                {<>
                  <div className="filters" aria-label="출처 필터">
                    <button aria-pressed={!source} onClick={() => setSource("")}>전체</button>
                    {sources.map((item) => <button key={item} aria-pressed={source === item} onClick={() => setSource(item)}>{item}</button>)}
                  </div>
                  <ul className="article-list">{visible.map((article) => <li key={article.id}>
                    <button aria-haspopup="dialog" onClick={() => void openArticle(article)}>
                      <span className="article-meta">{article.source}{article.published_at && ` · ${dateLabel(article.published_at)}`}</span>
                      <strong>{article.title}</strong>
                      <span className="article-summary-hint">짧게 읽기 →</span>
                    </button>
                  </li>)}</ul>
                  {!visible.length && !feedError && <p className="muted">표시할 글이 아직 없어요.</p>}
                </>}
              </section>
              <aside className="side-panel panel">
                <h2>내 관심 주제</h2>
                {user?.interests.length ? <>
                  <div className="chips">{topics.filter((topic) => user.interests.includes(topic.id)).map((topic) => <span key={topic.id}>{topic.label}</span>)}</div>
                  {!briefing && <p className="muted">저장된 맞춤 브리핑이 아직 없어요.</p>}
                </> : <p className="muted">관심 있는 분야를 고르면 분야별 인기 이슈를 확인할 수 있어요.</p>}
                <button className="button primary" onClick={() => requireLogin("관심 주제 선택", () => navigate("profile"))}>{user?.interests.length ? "관심 주제 관리" : "관심 주제 선택"}</button>
              </aside>
            </div>
          </>}
          {tab === "profile" && <>
            <div className="heading"><h1>{user ? "마이페이지" : register ? "회원가입" : "로그인"}</h1>{user && <p className="muted">{user.email}</p>}</div>
            {accountError && <p className="notice" role="alert">{accountError}</p>}
            {notice && <p className="notice" role="status">{notice}</p>}
            {!user ? <form className="panel auth-form" onSubmit={authenticate}>
              <label>이메일<input type="email" name="email" autoComplete="email" required /></label>
              <label>비밀번호<input type="password" name="password" autoComplete={register ? "new-password" : "current-password"} minLength={10} required /></label>
              <button className="button primary" disabled={busy}>{busy ? "확인 중…" : register ? "가입하기" : "로그인"}</button>
              <button type="button" className="text-button" onClick={() => { setRegister(!register); setAccountError(""); }}>{register ? "이미 계정이 있어요" : "처음이라면 회원가입"}</button>
            </form> : <>
              <section className="panel settings"><h2>어떤 주제에 관심 있나요?</h2>
                <div className="topic-options">{topics.map((topic) => <button className="button" key={topic.id} aria-pressed={selected.includes(topic.id)} onClick={() => setSelected((current) => current.includes(topic.id) ? current.filter((id) => id !== topic.id) : [...current, topic.id])}>{topic.label}</button>)}</div>
                <button className="button primary" onClick={() => void saveTopics()} disabled={busy}>관심 주제 저장</button>
              </section>
              <WeeklyReportPanel key={user.email} />
              <NewsTrends />
              <section className="panel settings"><h2>지난 브리핑</h2>
                {!history.length && <p className="muted">저장된 브리핑이 아직 없어요.</p>}
                <div className="filters">{history.map((entry) => <button key={entry.briefing_date} aria-pressed={historic?.briefing_date === entry.briefing_date} onClick={() => void request<Morning>(`me/briefings/${entry.briefing_date}`).then(setHistoric).catch(() => setAccountError("브리핑을 불러오지 못했어요."))}>{dateLabel(entry.briefing_date)}</button>)}</div>
                {historic && <MorningSections briefing={historic} />}
              </section>
              <button className="button" onClick={() => void signOut()}>로그아웃</button>
            </>}
          </>}
          {tab === "search" && <>
            <div className="heading"><h1>트렌드 검색</h1><p className="muted">키워드로 뉴스와 블로그를 찾고, 검색 관심도 추이를 확인하세요.</p></div>
            <form className="search-form" onSubmit={search}><input aria-label="검색어" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="검색어 입력" required /><select aria-label="정렬" value={sort} onChange={(event) => setSort(event.target.value === "date" ? "date" : "sim")}><option value="sim">관련도순</option><option value="date">최신순</option></select>
            <select aria-label="차트 기간" value={days} onChange={(event) => setDays(Number(event.target.value))}><option value={7}>7일</option><option value={30}>30일</option><option value={90}>90일</option></select><button className="button primary" disabled={searching}>검색</button></form>
            {searching && <p role="status" className="muted">검색 중이에요.</p>}
            {searched && !searching && <div className="search-results">
              <section className="panel"><h2>{searched} 검색 관심도</h2>
                {searchResult.trend?.points.length ? <><div className="chart" role="img" aria-label={`${searched}의 기간별 상대 검색 관심도`}>{searchResult.trend.points.map((point) => <span key={point.period} style={{ height: `${Math.max(2, point.ratio)}%` }} title={`${point.period}: ${point.ratio}`} />)}</div><div className="chart-dates"><small>{searchResult.trend.points[0].period}</small><small>{searchResult.trend.points.at(-1)?.period}</small></div><small>기간 내 최고 검색량을 100으로 표시한 상대 지표예요. 글별 조회수는 제공되지 않아요.</small></> : <p className="muted">표시할 검색 관심도가 없어요.</p>}
              </section>
              <section className="panel"><h2>뉴스</h2>{searchResult.news ? <Results items={searchResult.news} /> : <p className="muted">뉴스를 불러오지 못했어요.</p>}</section>
              <section className="panel"><h2>블로그</h2>{searchResult.blog ? <Results items={searchResult.blog} /> : <p className="muted">블로그를 불러오지 못했어요.</p>}</section>
            </div>}
          </>}
        </div>
      </main>
      <Drawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        label="글 읽기"
        context={detail ? <>{detail.source}{detail.published_at && ` · ${dateLabel(detail.published_at)}`}</> : null}
        nav={detail ? (() => {
          const index = visible.findIndex((article) => article.id === detail.id);
          return {
            onPrev: index > 0 ? () => void openArticle(visible[index - 1]) : undefined,
            onNext: index >= 0 && index < visible.length - 1 ? () => void openArticle(visible[index + 1]) : undefined,
          };
        })() : undefined}
        footer={detail && <>
          <a className="button primary" href={detail.url} target="_blank" rel="noreferrer">원문 열기 ↗</a>
          <button type="button" className="button" onClick={() => { setDetail(null); toast({ kind: "success", message: "다 읽었어요" }); }}>✓ 다 읽었어요</button>
        </>}
      >
        {detail && <>
          <h2>{detail.title}</h2>
          {detail.briefing ? <>
            <div className="preview"><small>요약</small><p>{detail.briefing.summary}</p></div>
            <div><p className="issue-label">읽어볼 이유</p><p style={{ margin: 0 }}>{detail.briefing.why_read}</p></div>
            {detail.briefing.evidence && <blockquote>{detail.briefing.evidence}</blockquote>}
          </> : <ArticleAiSummary key={detail.id} item={{ title: detail.title, url: detail.url, description: "" }} />}
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>원문은 새 탭으로 열려요. 돌아오면 이 창이 그대로 있어요.</p>
        </>}
      </Drawer>
      <LoginRequiredModal
        open={loginFor !== ""}
        feature={loginFor}
        onClose={() => setLoginFor("")}
        onSignUp={() => { setLoginFor(""); setRegister(true); navigate("profile"); }}
        onSignIn={() => { setLoginFor(""); setRegister(false); navigate("profile"); }}
      />
    </div>
  );
}
