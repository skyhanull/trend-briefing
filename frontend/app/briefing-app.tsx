"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { NewsTrends } from "./news-trends";
import { Sidebar, type View } from "./components/shell/sidebar";
import { Topbar } from "./components/shell/topbar";
import { TodayAside, TodayView } from "./components/briefing/today";
import { Reader } from "./components/briefing/reader";
import { LoginRequiredModal } from "./components/ui/overlay";
import { ToastProvider, useToast } from "./components/ui/toast";
import { ICON, LineIcon } from "./components/shell/icons";
import {
  dateLabel, request, reviewReasons,
  type AiSummary, type History, type Issue, type Morning, type NewsReport, type Result, type Review, type ReviewReason, type Topic, type Trend, type User,
} from "./lib/api";
import { fromBriefing, fromNews, type Keyword } from "./lib/keywords";
import { useKnown, weekDates } from "./lib/known";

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

function BriefingScreen() {
  const toast = useToast();
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("today");
  const [user, setUser] = useState<User | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  const [briefing, setBriefing] = useState<Morning | null>(null);
  const [news, setNews] = useState<NewsReport | null>(null);
  const [feedError, setFeedError] = useState("");
  const [historic, setHistoric] = useState<Morning | null>(null);
  const [accountError, setAccountError] = useState("");
  const [busy, setBusy] = useState(false);
  const [register, setRegister] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"sim" | "date">("sim");
  const [days, setDays] = useState(30);
  const [searched, setSearched] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<{ news?: Result[]; blog?: Result[]; trend?: Trend }>({});
  const [field, setField] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [reading, setReading] = useState<{ keyword: Keyword; index: number } | null>(null);
  const [loginFor, setLoginFor] = useState("");

  const known = useKnown(Boolean(user));

  useEffect(() => {
    let active = true;
    void request<Topic[]>("topics").then((data) => { if (active) setTopics(data); }).catch(() => {});
    void request<User>("me").then((data) => {
      if (active) { setUser(data); setSelected(data.interests); }
    }).catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  // 로그인 후: 내 최신 브리핑 / 로그인 전: 이번 주 뉴스 분석 (모두에게 같은 화면)
  useEffect(() => {
    if (!ready) return;
    let active = true;
    if (user) {
      void request<History[]>("me/briefings").then(async (data) => {
        if (!active) return;
        setHistory(data);
        if (data.length) {
          const latest = await request<Morning>(`me/briefings/${data[0].briefing_date}`);
          if (active) setBriefing(latest);
        } else setBriefing({ briefing_date: "", topics: [] });
      }).catch(() => { if (active) setFeedError("브리핑을 불러오지 못했어요."); });
    } else {
      void request<NewsReport>("news-analysis").then((data) => { if (active) setNews(data); })
        .catch(() => { if (active) setNews({ week_start: "", week_end: "", keywords: [] }); });
    }
    return () => { active = false; };
  }, [ready, user]);

  const keywords = useMemo<Keyword[] | null>(() => {
    if (!ready) return null;
    if (user) return briefing ? fromBriefing(briefing) : null;
    return news ? fromNews(news) : null;
  }, [ready, user, briefing, news]);

  const fieldTopics = useMemo(() => {
    const ids = user ? user.interests : [];
    const list = user ? topics.filter((t) => ids.includes(t.id)) : topics.filter((t) => keywords?.some((k) => k.fieldId === t.id));
    return list.map((t) => ({ ...t, count: keywords ? keywords.filter((k) => k.fieldId === t.id).length : undefined }));
  }, [topics, user, keywords]);

  const today = known.today;
  const week = (today ? weekDates(today) : []).map((date) => ({ date, known: known.week[date]?.length ?? 0 }));
  const doneCount = (keywords ?? []).filter((k) => k.pick3 && known.todayIds.includes(k.id)).length;
  const dateText = today ? dateLabel(briefing?.briefing_date || today) : "";

  function navigate(next: View) {
    setView(next); setAccountError(""); setReading(null);
  }
  function join(isRegister: boolean) {
    setLoginFor(""); setRegister(isRegister); navigate("profile");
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
      setUser(profile); setSelected(profile.interests); setNews(null);
      toast({ kind: "success", message: register ? "가입했어요. 관심 분야를 골라 주세요" : "로그인했어요" });
      if (profile.interests.length) navigate("today");
    } catch (error) { setAccountError((error as Error).message); }
    finally { setBusy(false); }
  }

  async function saveTopics() {
    setBusy(true); setAccountError("");
    try {
      const data = await request<{ interests: string[] }>("me/interests", {
        method: "PUT", body: JSON.stringify({ topics: selected }),
      });
      setUser((current) => current ? { ...current, interests: data.interests } : current);
      toast({ kind: "success", message: "관심 분야를 저장했어요 · 내일 브리핑부터 반영돼요" });
    } catch (error) { setAccountError((error as Error).message); }
    finally { setBusy(false); }
  }

  async function signOut() {
    try {
      await request("auth/logout", { method: "POST" });
      setUser(null); setSelected([]); setBriefing(null); setHistoric(null); setHistory([]); setField(null);
      navigate("today");
    } catch (error) { setAccountError((error as Error).message); }
  }

  async function runSearch(raw: string) {
    const keyword = raw.trim();
    if (!keyword) return;
    setSearching(true); setSearched(keyword);
    const value = encodeURIComponent(keyword);
    const [newsRes, blog, trend] = await Promise.allSettled([
      request<{ items: Result[] }>(`search/naver?q=${value}&kind=news&sort=${sort}`),
      request<{ items: Result[] }>(`search/naver?q=${value}&kind=blog&sort=${sort}`),
      request<Trend>(`search/naver/trends?q=${value}&days=${days}`),
    ]);
    setSearchResult({
      news: newsRes.status === "fulfilled" ? newsRes.value.items : undefined,
      blog: blog.status === "fulfilled" ? blog.value.items : undefined,
      trend: trend.status === "fulfilled" ? trend.value : undefined,
    });
    setSearching(false);
  }

  function toggleKnown(k: Keyword) {
    const on = known.toggle(k.id);
    const after = (keywords ?? []).filter((x) => x.pick3 && (x.id === k.id ? on : known.todayIds.includes(x.id))).length;
    toast(on
      ? { kind: "success", message: <><b>{k.name}</b> 알겠어요{k.pick3 && ` · 오늘 목표 ${Math.min(after, 3)} / 3`}</>, action: { label: "되돌리기", onClick: () => known.toggle(k.id) } }
      : { kind: "info", message: <><b>{k.name}</b> 알겠어요를 취소했어요</> });
  }

  const todayProps = {
    loggedIn: Boolean(user),
    dateText,
    keywords,
    error: feedError,
    field,
    week,
    today,
    knownIds: known.todayIds,
    lastWeekTotal: known.lastWeekTotal,
    selected: pick,
    onSelect: setPick,
    onToggle: toggleKnown,
    onOpenPost: (keyword: Keyword, index: number) => setReading({ keyword, index }),
    onLocked: setLoginFor,
    onPerspective: (k: Keyword) => toast({ kind: "info", message: <><b>{k.name}</b> 관점 비교는 다음 업데이트에서 열려요</> }),
    onInterest: (k: Keyword) => { setQuery(k.name); navigate("search"); void runSearch(k.name); },
    onRecord: (k: Keyword) => { if (!known.todayIds.includes(k.id)) toggleKnown(k); else toast({ kind: "info", message: "이미 기록에 담겨 있어요" }); },
    onEmptyAction: () => navigate("profile"),
  };

  const placeholder = (title: string, text: string) => <>
    <h1 className="mb-h1">{title}</h1>
    <div className="mb-empty mb-glass" style={{ padding: 40 }}>
      <LineIcon d={ICON.spark} size={40} color="#1A1A1A" width={1.6} />
      <strong style={{ fontSize: 18 }}>준비 중이에요</strong>
      <span className="muted">{text}</span>
      <button type="button" className="mb-btn-ink" onClick={() => navigate("today")}>오늘의 브리핑으로</button>
    </div>
  </>;

  return (
    <div className="mb-page">
      <div className="mb-wrap">
        <Sidebar
          user={user}
          view={view}
          todayCount={keywords?.length ?? 0}
          topics={fieldTopics}
          field={field}
          doneCount={doneCount}
          onNavigate={navigate}
          onField={(id) => { setField(id); navigate("today"); }}
          onLocked={setLoginFor}
          onJoin={join}
        />
        <main className="mb-main">
          <Topbar loggedIn={Boolean(user)} query={query} onQuery={setQuery} onSearch={() => { navigate("search"); void runSearch(query); }} onJoin={join} />

          {view === "today" && <TodayView {...todayProps} />}
          {view === "interest" && placeholder("관심 키워드", "담아 둔 키워드의 현황과 이유를 한 번에 보는 화면이에요. 키워드 담기 API가 생기면 열려요.")}
          {view === "map" && placeholder("트렌드 지도", "지금 뜨는 것, 대세인 것, 식는 것을 한눈에 보는 화면이에요.")}
          {view === "knowledge" && placeholder("지식 기록", "그동안 본 키워드와 읽은 글을 다시 보는 화면이에요. 읽은 글 기록 API가 생기면 열려요.")}

          {view === "profile" && <div className="mb-content">
            <div><h1 className="mb-h1">{user ? "내 프로필" : register ? "회원가입" : "로그인"}</h1>{user && <p className="mb-date">{user.email}</p>}</div>
            {accountError && <p className="notice" role="alert">{accountError}</p>}
            {!user ? <form className="panel auth-form" onSubmit={authenticate}>
              <label>이메일<input type="email" name="email" autoComplete="email" required /></label>
              <label>비밀번호<input type="password" name="password" autoComplete={register ? "new-password" : "current-password"} minLength={10} required /></label>
              <button className="button primary large" disabled={busy}>{busy ? "확인 중…" : register ? "가입하기" : "로그인"}</button>
              <button type="button" className="text-button" onClick={() => { setRegister(!register); setAccountError(""); }}>{register ? "이미 계정이 있어요" : "처음이라면 회원가입"}</button>
            </form> : <>
              <section className="panel settings"><h2>관심 분야</h2>
                <p className="muted" style={{ margin: 0 }}>고른 분야에서 매일 아침 알아두면 좋은 것을 골라 드려요.</p>
                <div className="topic-options">{topics.map((topic) => <button className="button" key={topic.id} aria-pressed={selected.includes(topic.id)} onClick={() => setSelected((current) => current.includes(topic.id) ? current.filter((id) => id !== topic.id) : [...current, topic.id])}>{selected.includes(topic.id) ? "✓ " : "+ "}{topic.label}</button>)}</div>
                <button className="button primary" onClick={() => void saveTopics()} disabled={busy}>저장</button>
              </section>
              <WeeklyReportPanel key={user.email} />
              <NewsTrends />
              <section className="panel settings"><h2>지난 브리핑</h2>
                {!history.length && <p className="muted">저장된 브리핑이 아직 없어요.</p>}
                <div className="filters">{history.map((entry) => <button key={entry.briefing_date} aria-pressed={historic?.briefing_date === entry.briefing_date} onClick={() => void request<Morning>(`me/briefings/${entry.briefing_date}`).then(setHistoric).catch(() => setAccountError("브리핑을 불러오지 못했어요."))}>{dateLabel(entry.briefing_date)}</button>)}</div>
                {historic && <MorningSections briefing={historic} />}
              </section>
              <button className="button" style={{ alignSelf: "flex-start" }} onClick={() => void signOut()}>로그아웃</button>
            </>}
          </div>}

          {view === "search" && <div className="mb-content">
            <div><h1 className="mb-h1">트렌드 검색</h1><p className="mb-date">키워드로 뉴스와 블로그를 찾고, 검색 관심도 추이를 확인하세요.</p></div>
            <form className="search-form" onSubmit={(event) => { event.preventDefault(); void runSearch(query); }}><input aria-label="검색어" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="검색어 입력" required /><select aria-label="정렬" value={sort} onChange={(event) => setSort(event.target.value === "date" ? "date" : "sim")}><option value="sim">관련도순</option><option value="date">최신순</option></select>
            <select aria-label="차트 기간" value={days} onChange={(event) => setDays(Number(event.target.value))}><option value={7}>7일</option><option value={30}>30일</option><option value={90}>90일</option></select><button className="button primary" disabled={searching}>검색</button></form>
            {searching && <p role="status" className="muted">검색 중이에요.</p>}
            {searched && !searching && <div className="search-results">
              <section className="panel"><h2>{searched} 검색 관심도</h2>
                {searchResult.trend?.points.length ? <><div className="chart" role="img" aria-label={`${searched}의 기간별 상대 검색 관심도`}>{searchResult.trend.points.map((point) => <span key={point.period} style={{ height: `${Math.max(2, point.ratio)}%` }} title={`${point.period}: ${point.ratio}`} />)}</div><div className="chart-dates"><small>{searchResult.trend.points[0].period}</small><small>{searchResult.trend.points.at(-1)?.period}</small></div><small>기간 내 최고 검색량을 100으로 표시한 상대 지표예요.</small></> : <p className="muted">표시할 검색 관심도가 없어요.</p>}
              </section>
              <section className="panel"><h2>뉴스</h2>{searchResult.news ? <Results items={searchResult.news} /> : <p className="muted">뉴스를 불러오지 못했어요.</p>}</section>
              <section className="panel"><h2>블로그</h2>{searchResult.blog ? <Results items={searchResult.blog} /> : <p className="muted">블로그를 불러오지 못했어요.</p>}</section>
            </div>}
          </div>}
        </main>
        {view === "today" && <TodayAside {...todayProps} />}
      </div>

      <Reader
        keyword={reading?.keyword ?? null}
        index={reading?.index ?? 0}
        onIndex={(index) => setReading((r) => r && { ...r, index })}
        onClose={() => setReading(null)}
        onDone={() => {
          if (!reading) return;
          const last = reading.index >= reading.keyword.posts.length - 1;
          if (last) { setReading(null); if (user && !known.todayIds.includes(reading.keyword.id)) toggleKnown(reading.keyword); else toast({ kind: "success", message: "다 읽었어요" }); }
          else setReading({ ...reading, index: reading.index + 1 });
        }}
      />
      <LoginRequiredModal open={loginFor !== ""} feature={loginFor} onClose={() => setLoginFor("")} onSignUp={() => join(true)} onSignIn={() => join(false)} />
    </div>
  );
}
