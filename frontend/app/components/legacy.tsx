"use client";

/* 기존 화면에서 옮겨 온 기능 — 브리핑 검토·주간 리포트·검색 결과 목록. 프로필 > 실험 기능에서 씀 */
import { useState } from "react";
import { dateLabel, request, reviewReasons, type AiSummary, type Issue, type Morning, type Result, type Review, type ReviewReason, type Topic } from "../lib/api";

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

export function Results({ items }: { items: Result[] }) {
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

export function MorningSections({ briefing }: { briefing: Morning }) {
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

export function WeeklyReportPanel() {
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

