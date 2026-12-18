"use client";

import { useEffect, useState } from "react";

type Trend = {
  keyword: string;
  previous: number;
  current: number;
  change: number;
  previous_share: number | null;
  current_share: number | null;
  previous_domains: number;
  domains: number;
  title_duplicates: number;
  daily: { date: string; count: number }[];
  peak_date: string | null;
  articles: { url: string; title: string; domain: string }[];
};
type Report = {
  previous_start: string;
  week_start: string;
  week_end: string;
  previous_total: number;
  current_total: number;
  collection: { raw_count: number; unique_count: number; incomplete_keywords: string[] } | null;
  keywords: Trend[];
};

function percent(value: number | null) {
  return value === null ? "—" : `${value}%`;
}

function SearchInterest({ trend }: { trend: Trend }) {
  const [points, setPoints] = useState<Record<string, number>>();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  async function compare() {
    setLoading(true);
    setFailed(false);
    try {
      const response = await fetch(`/api/briefing/news-analysis/interest?keyword=${encodeURIComponent(trend.keyword)}`);
      if (!response.ok) throw new Error("Interest unavailable");
      const rows: { period: string; ratio: number }[] = await response.json();
      setPoints(Object.fromEntries(rows.map(({ period, ratio }) => [period, ratio])));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return <section>
    {points === undefined ? <button className="button" type="button" disabled={loading} onClick={compare}>
      {loading ? "검색 관심도 조회 중…" : "같은 기간 검색 관심도 비교"}
    </button> : <>
      <h4>같은 기간의 네이버 검색 관심도</h4>
      {Object.keys(points).length ? <div className="chart" role="img" aria-label={trend.daily.map(({ date }) =>
        `${date}: ${points[date] ?? "데이터 없음"}`).join(", ")}>
        {trend.daily.map(({ date }) => <span key={date} style={{ height: `${points[date] ?? 0}%` }} title={`${date} · ${points[date] ?? "데이터 없음"}`} />)}
      </div> : <p className="muted">이 기간의 검색 관심도 데이터가 없어요.</p>}
      <p className="muted">두 주를 한 번에 조회한 상대 지표예요. 기간 내 최고 검색량이 100이에요.</p>
    </>}
    {failed && <p role="alert">검색 관심도를 불러오지 못했어요.</p>}
  </section>;
}

export function NewsTrends() {
  const [report, setReport] = useState<Report | null>();
  const [error, setError] = useState(false);
  const [ai, setAi] = useState("");
  const [aiError, setAiError] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const [keyword, setKeyword] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/briefing/news-analysis", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Report unavailable");
        return response.json();
      })
      .then(setReport)
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, []);

  async function explain() {
    setSummarizing(true);
    setAiError("");
    try {
      const response = await fetch("/api/briefing/weekly-summary?kind=news", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail ?? "AI 해석을 만들지 못했어요.");
      setAi(data.summary);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "AI 해석을 만들지 못했어요.");
    } finally {
      setSummarizing(false);
    }
  }

  const comparable = Boolean(report?.previous_total && report.current_total);
  const ordered = [...(report?.keywords ?? [])].sort((a, b) => b.change - a.change);
  const groups = [
    { label: "언급 증가", items: ordered.filter((item) => item.change > 0).slice(0, 5) },
    { label: "언급 감소", items: [...ordered].reverse().filter((item) => item.change < 0).slice(0, 5) },
  ];
  const selected = ordered.find((item) => item.keyword === keyword) ?? ordered[0];
  const peak = Math.max(1, ...(selected?.daily.map((day) => day.count) ?? []));

  return <section className="panel settings news-trends">
    <h2>주간 뉴스 동향</h2>
    {error ? <p role="alert">동향 리포트를 불러오지 못했어요.</p> :
      report === undefined ? <p role="status">분석 결과를 불러오는 중이에요.</p> :
      report === null ? <p className="muted">저장된 동향 리포트가 아직 없어요.</p> : <>
        <p>{report.previous_start} ~ {report.week_end} · 전주 {report.previous_total}건 / 지난주 {report.current_total}건</p>
        <p className="muted">수집 표본에서 제목·설명에 키워드가 나온 고유 URL을 셌어요. 0건은 수집 기사에서 관측되지 않았다는 뜻이에요.</p>
        {report.collection && <p className="muted">
          최근 수집 응답 {report.collection.raw_count}건 · 저장 대상 고유 URL {report.collection.unique_count}건
          {!!report.collection.incomplete_keywords.length && ` · 수집 범위 미확인: ${report.collection.incomplete_keywords.join(", ")}`}
        </p>}
        {comparable ? groups.map(({ label, items }) => <div key={label}>
          <h3>{label}</h3>
          {!items.length && <p className="muted">해당 키워드가 없어요.</p>}
          {items.map((item) => <button key={item.keyword} type="button" className="trend-row" aria-pressed={selected?.keyword === item.keyword} onClick={() => setKeyword(item.keyword)}>
            <strong>{item.keyword}</strong>
            <span>{item.previous} → {item.current}건 ({item.change > 0 ? "+" : ""}{item.change})</span>
            <small>{percent(item.previous_share)} → {percent(item.current_share)}</small>
          </button>)}
        </div>) : <p className="muted">두 주 모두에 수집 기사가 있어야 증감을 비교할 수 있어요.</p>}
        {ordered.length > 0 && <label>분석 키워드 <select value={selected?.keyword} onChange={(event) => setKeyword(event.target.value)}>
          {ordered.map((item) => <option key={item.keyword}>{item.keyword}</option>)}
        </select></label>}
        {comparable && <button type="button" className="button" onClick={explain} disabled={summarizing}>
          {summarizing ? "해석 중…" : "한 주의 동향 AI 해석"}
        </button>}
        {ai && <p className="preview" role="status">{ai}</p>}
        {aiError && <p role="alert">{aiError}</p>}
        {selected && <div className="preview">
          <h3>{selected.keyword} · 일별 기사 수</h3>
          <div className="chart" role="img" aria-label={selected.daily.map((day) => `${day.date} ${day.count}건`).join(", ")}>
            {selected.daily.map((day) => <span key={day.date} style={{ height: `${day.count / peak * 100}%` }} title={`${day.date} · ${day.count}건`} />)}
          </div>
          <p className="muted">고유 출처 도메인 {selected.previous_domains} → {selected.domains}곳 · 지난주 동일 제목 후보 {selected.title_duplicates}건</p>
          <SearchInterest key={selected.keyword} trend={selected} />
          {selected.peak_date && <><h4>{selected.peak_date} · 지난주 최다 보도일</h4>
            <ul className="result-list">{selected.articles.map((article) => <li key={article.url}>
              <a href={article.url} target="_blank" rel="noreferrer">{article.title}</a> <small>{article.domain}</small>
            </li>)}</ul>
          </>}
        </div>}
      </>}
  </section>;
}
