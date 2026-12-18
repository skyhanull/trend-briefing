"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { shortDate } from "../../lib/api";
import { ZONE_BG, ZONE_COLOR, ZONE_LABEL, type Keyword } from "../../lib/keywords";
import { actions, useStore } from "../../lib/store";
import { postOf, useRelated, useTrends } from "../../lib/trend";
import { useApp } from "../app/context";
import { LineChart } from "../charts";
import { useToast } from "../ui/toast";

const COMPARE_COLORS = ["#8FA3E6", "#C9A25A"];

/** 시안 ④ 키워드 상세 — 모든 키워드 클릭이 모이는 곳 */
export function KeywordPage() {
  const params = useParams<{ name: string }>();
  const name = decodeURIComponent(params.name);
  const app = useApp();
  const store = useStore();
  const toast = useToast();
  const router = useRouter();
  const [compare, setCompare] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");

  const today = app.findKeyword(name);
  const trend = useTrends([name, ...compare], 30);
  const main = trend(name);
  const related = useRelated(name);
  const zone = today?.zone ?? main?.zone ?? "quiet";
  const added = store.interests.some((i) => i.name === name);
  const alert = store.alerts.includes(name);

  // 왜 이렇게 움직일까 — 최근 뉴스 · 블로그 · 관련도 높은 뉴스
  const reasonCards = related ? [
    related.recent[0] && { label: "최근 뉴스", sub: "지금 나오는 이야기", post: postOf(related.recent[0], "최근 뉴스", "뉴스") },
    related.blog[0] && { label: "블로그", sub: "실제로 써 본 이야기", post: postOf(related.blog[0], "블로그", "블로그") },
    related.news.find((n) => n.url !== related.recent[0]?.url) && { label: "많이 본 기사", sub: "관련도가 높은 글", post: postOf(related.news.find((n) => n.url !== related.recent[0]?.url)!, "많이 본 기사", "뉴스") },
  ].filter(Boolean).filter((c, i, all) => all.findIndex((x) => x && c && x.post.url === c.post.url) === i) as { label: string; sub: string; post: Keyword["posts"][number] }[] : [];

  // 이 순서로 읽어 보세요 — 오늘 브리핑에 있으면 그 순서, 없으면 위 카드 순서
  const reading: Keyword = today ?? { id: `kw:${name}`, name, zone, count: "", pick3: false, why: "", posts: reasonCards.map((c) => c.post) };
  const readPosts = today?.posts.length ? today.posts : reasonCards.map((c) => c.post);
  const reasonKw: Keyword = { ...reading, posts: reasonCards.map((c) => c.post) };

  const together = (app.keywords ?? []).filter((k) => k.name !== name && (!today?.fieldId || k.fieldId === today.fieldId)).slice(0, 3);
  const weekNews = related ? related.recent.filter((r) => r.published_on).length : null;
  const dates: [string, string] | undefined = main ? [shortDate(main.points[0].period), shortDate(main.points.at(-1)!.period)] : undefined;

  const why = today?.why ?? (main?.weekChange == null ? "검색 관심도 데이터가 아직 부족해요. 관련 기사로 흐름을 먼저 살펴보세요."
    : main.weekChange >= 0 ? `최근 7일 검색 관심도가 그 전 주보다 ${main.weekChange}% 올랐어요. 아래 글들에서 계기를 확인해 보세요.`
    : `최근 7일 검색 관심도가 그 전 주보다 ${Math.abs(main.weekChange)}% 내렸어요. 관심이 다른 데로 옮겨 가는 중일 수 있어요.`);

  function addCompare() {
    const v = draft.trim();
    if (v && v !== name && !compare.includes(v) && compare.length < 2) setCompare([...compare, v]);
    setDraft(""); setAdding(false);
  }

  return <main className="mb-main" style={{ gap: 20, paddingTop: 6 }}>
    <button type="button" className="mb-back" onClick={() => router.back()}>← 돌아가기</button>

    <section className="mb-glass mb-hero">
      <div style={{ flex: "1 1 380px", minWidth: 0 }}>
        <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
          {today?.field && <span className="mb-mini" style={{ color: "var(--color-sub)", fontWeight: 700 }}>{today.field}</span>}
          <span className="mb-mini" style={{ background: ZONE_BG[zone], color: zone === "hot" ? "#fff" : ZONE_COLOR[zone], fontWeight: 700 }}>{ZONE_LABEL[zone]}</span>
          {today?.pick3 && <span className="mb-mini pick">오늘의 3</span>}
        </div>
        <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: "-0.03em" }}>{name}</h1>
        {today?.def && <p style={{ margin: "6px 0 0", fontSize: 16, lineHeight: 1.6 }}>{today.def}</p>}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="mb-btn-ink" style={{ minHeight: 46 }} aria-pressed={added} onClick={() => app.toggleInterest(name)}>{added ? "★ 관심 키워드에 담김" : "☆ 관심 키워드로 담기"}</button>
        <Link href={`/keyword/${encodeURIComponent(name)}/perspective`} className="mb-btn-line">관점 비교</Link>
      </div>
      <div style={{ flex: "1 1 100%", display: "flex", flexWrap: "wrap", gap: 10 }}>
        <Stat label="지금 상태" value={ZONE_LABEL[zone]} color={ZONE_COLOR[zone]} sub={today ? "오늘 브리핑 기준" : "최근 7일 흐름 기준"} />
        <Stat label="검색 관심도" value={main ? String(main.latest) : main === null ? "—" : "…"} sub="지난 30일 최고 = 100" />
        <Stat label="주간 관심 변화" value={main?.weekChange == null ? (main === undefined ? "…" : "—") : `${main.weekChange > 0 ? "+" : ""}${main.weekChange}%`} color="#3F5BD9" sub="지난주보다" />
        <Stat label="기사" value={today ? today.count : weekNews === null ? "…" : `${weekNews}건`} sub={today ? "오늘 브리핑에 묶인 기사" : "최근 검색된 뉴스"} />
      </div>
    </section>

    <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
      <div style={{ flex: "999 1 480px", minWidth: 0, display: "flex", flexDirection: "column", gap: 20 }}>
        <section className="mb-glass mb-panel">
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
            <h2 className="mb-panel-h">한 달 동안 어떻게 움직였나</h2>
            <span style={{ fontSize: 12, color: "var(--color-sub)" }}>{dates ? `${dates[0]} – ${dates[1]} · 검색 관심도` : "검색 관심도"}</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span className="mb-legend main"><i style={{ background: "#3F5BD9" }} />{name}</span>
            {compare.map((c, i) => <span key={c} className="mb-legend"><i style={{ borderTop: `3px dashed ${COMPARE_COLORS[i]}`, height: 0 }} />{c}
              <button type="button" aria-label={`${c} 빼기`} onClick={() => setCompare(compare.filter((x) => x !== c))}>×</button></span>)}
            {compare.length < 2 && (adding
              ? <form onSubmit={(e) => { e.preventDefault(); addCompare(); }} style={{ display: "flex", gap: 6 }}>
                <input autoFocus aria-label="같이 볼 키워드" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={addCompare} placeholder="키워드 입력" style={{ minHeight: 32, width: 140, padding: "0 10px" }} />
              </form>
              : <button type="button" className="mb-legend add" onClick={() => setAdding(true)}>＋ 키워드 얹어 보기</button>)}
          </div>
          {main === undefined && <div className="mb-skel" style={{ height: 200 }} />}
          {main === null && <p className="muted" style={{ margin: 0 }}>검색 관심도 데이터를 불러오지 못했어요. 관련 글은 아래에서 볼 수 있어요.</p>}
          {main && <LineChart
            label={`지난 30일 검색 관심도: ${name} ${Math.round(main.points[0].ratio)}에서 ${main.latest}으로${compare.map((c) => trend(c) ? `, ${c} ${trend(c)!.latest}` : "").join("")}`}
            dates={dates}
            series={[
              { name, values: main.points.map((p) => p.ratio), color: "#3F5BD9", fill: true },
              ...compare.map((c, i) => ({ name: c, values: trend(c)?.points.map((p) => p.ratio) ?? [], color: COMPARE_COLORS[i], dashed: true })),
            ]}
          />}
          {main && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{trendSentence(main.weekChange)}{compare.length > 0 && " 얹어 본 키워드는 각자 기간 최고를 100으로 놓고 그렸어요."}</p>}
        </section>

        <section className="mb-glass mb-panel">
          <h2 className="mb-panel-h">왜 이렇게 움직일까?</h2>
          <p style={{ margin: 0, lineHeight: 1.6 }}>{why}</p>
          {related === undefined && <div style={{ display: "flex", gap: 12 }}>{[0, 1, 2].map((i) => <div key={i} className="mb-reason" style={{ minHeight: 110 }}><span className="mb-skel" style={{ width: "40%" }} /><span className="mb-skel" /><span className="mb-skel" style={{ width: "70%" }} /></div>)}</div>}
          {related === null && <p className="muted" style={{ margin: 0 }}>관련 글을 찾지 못했어요.</p>}
          {reasonCards.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            {reasonCards.map((c, i) => <button key={`${i}-${c.post.url}`} type="button" className="mb-reason" aria-haspopup="dialog" onClick={() => app.openReader(reasonKw, i)}>
              <span style={{ fontSize: 12, fontWeight: 800, color: "var(--color-accent)" }}>{c.label} <span style={{ fontWeight: 500, color: "var(--color-sub)" }}>· {c.sub}</span></span>
              <span style={{ fontWeight: 800, lineHeight: 1.45 }}>{c.post.title}</span>
              <span style={{ marginTop: "auto", display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--color-sub)" }}><span>{c.post.time}</span><span style={{ fontWeight: 700, color: "var(--color-ink)" }}>짧게 보기</span></span>
            </button>)}
          </div>}
          <p style={{ margin: 0, fontSize: 12, color: "var(--color-sub)" }}>요약은 원문을 바탕으로 AI가 정리해요 · 원문을 못 가져온 글은 ‘검색 설명 기반’으로 표시해요</p>
        </section>
      </div>

      <aside style={{ flex: "1 1 300px", maxWidth: 380, minWidth: 0, display: "flex", flexDirection: "column", gap: 20 }}>
        <section className="mb-glass mb-side-card">
          <h2 style={{ margin: "0 0 4px", fontSize: 17, fontWeight: 800 }}>이 순서로 읽어 보세요</h2>
          <p style={{ margin: "0 0 6px", fontSize: 13, color: "var(--color-sub)" }}>처음이면 1번부터</p>
          {readPosts.length === 0 && <p className="muted" style={{ margin: 0, fontSize: 13 }}>읽을 글을 찾는 중이에요…</p>}
          {readPosts.map((po, i) => <button key={`${i}-${po.url}`} type="button" className="mb-order" aria-haspopup="dialog" onClick={() => app.openReader({ ...reading, posts: readPosts }, i)}>
            <span className="mb-order-n">{i + 1}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="mb-mini" style={i === 0 ? { background: "var(--color-accent-soft)", color: "var(--color-accent-ink)", fontWeight: 700 } : { color: "var(--color-sub)", fontWeight: 700 }}>{po.tag}</span>
              <span style={{ display: "block", fontWeight: 800, marginTop: 4 }}>{po.title}</span>
              <span style={{ fontSize: 12, color: "var(--color-sub)" }}>{po.time}</span>
            </span>
          </button>)}
        </section>

        {together.length > 0 && <section className="mb-glass mb-side-card">
          <h2 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800 }}>같이 나오는 키워드</h2>
          {together.map((k) => <Link key={k.id} href={`/keyword/${encodeURIComponent(k.name)}`} className="mb-together">
            {k.name}
            {k.pick3 ? <span className="mb-mini pick">오늘의 3</span> : <span style={{ fontSize: 12, fontWeight: 800, color: ZONE_COLOR[k.zone] }}>{ZONE_LABEL[k.zone]}</span>}
          </Link>)}
        </section>}

        <section className="mb-glass mb-side-card">
          <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, fontWeight: 800, cursor: "pointer" }}>
            브리핑에 뜨면 알려주기
            <input type="checkbox" role="switch" className="mb-switch" checked={alert} onChange={() => app.requireLogin("알림", () => {
              const on = actions.toggleAlert(name);
              toast({ kind: on ? "info" : "info", message: on ? <><b>{name}</b>가 떠오르면 알려 드릴게요</> : <><b>{name}</b> 알림을 껐어요</> });
            })} />
          </label>
          <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--color-sub)", lineHeight: 1.5 }}>떠오르는 중이 되면 다음 날 아침 브리핑 맨 위에 올려 드려요.</p>
        </section>
      </aside>
    </div>
  </main>;
}

function Stat({ label, value, sub, color = "#2A2B7C" }: { label: string; value: string; sub: string; color?: string }) {
  return <div className="mb-stat">
    <div style={{ fontSize: 13, color: "var(--color-sub)" }}>{label}</div>
    <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color }}>{value}</div>
    <div style={{ fontSize: 12, color: "var(--color-sub)" }}>{sub}</div>
  </div>;
}

function trendSentence(change: number | null) {
  if (change === null) return "아직 비교할 만큼 데이터가 쌓이지 않았어요.";
  if (change >= 20) return "빠르게 오르는 중이에요.";
  if (change >= 5) return "천천히 오르는 중이에요.";
  if (change > -10) return "큰 변화 없이 비슷하게 가고 있어요.";
  return "관심이 줄어드는 중이에요.";
}
