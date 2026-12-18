"use client";

import { useState } from "react";
import Link from "next/link";
import { shortDate } from "../../lib/api";
import { ZONE_BG, ZONE_COLOR, ZONE_LABEL, type Keyword } from "../../lib/keywords";
import { actions, useStore } from "../../lib/store";
import { postOf, useRelated, useTrends } from "../../lib/trend";
import { useApp } from "../app/context";
import { LineChart } from "../charts";
import { Modal } from "../ui/overlay";
import { useToast } from "../ui/toast";

const LINES = [{ color: "#2A2B7C" }, { color: "#3F5BD9" }, { color: "#8FA3E6", dashed: true }, { color: "#C9A25A", dashed: true }, { color: "#6B6353", dashed: true }];
const PERIODS = [7, 30, 90];

/** 시안 ⑦ 관심 키워드 — 담은 키워드의 현황 · 추이 · 이유 */
export function InterestsPage() {
  const app = useApp();
  const store = useStore();
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [draft, setDraft] = useState("");
  const [tab, setTab] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const names = store.interests.map((i) => i.name);
  const trend = useTrends(names, days);
  const current = names.includes(tab ?? "") ? tab! : names[0];

  function add(event: React.FormEvent) {
    event.preventDefault();
    const v = draft.trim();
    if (!v) return;
    if (names.includes(v)) toast({ kind: "info", message: <><b>{v}</b>는 이미 담겨 있어요</> });
    else app.toggleInterest(v);
    setDraft("");
  }

  const firstReady = names.map((n) => trend(n)).find(Boolean);
  const dates: [string, string] | undefined = firstReady ? [shortDate(firstReady.points[0].period), shortDate(firstReady.points.at(-1)!.period)] : undefined;
  const leader = names.map((n) => ({ n, s: trend(n) })).filter((x) => x.s).sort((a, b) => (b.s!.weekChange ?? -999) - (a.s!.weekChange ?? -999))[0];

  return <main className="mb-main" style={{ paddingTop: 6 }}>
    <div>
      <h1 className="mb-h1" style={{ marginBottom: 4 }}>관심 키워드</h1>
      <p className="mb-date" style={{ margin: 0 }}>담아 둔 키워드가 지금 어떤 상태고, 왜 움직이는지 한 번에 봐요.</p>
    </div>

    <form role="search" className="mb-glass mb-int-bar" onSubmit={add}>
      <label htmlFor="mb-kw" className="sr-only">담은 키워드</label>
      <div className="mb-int-chips">
        {names.map((n, i) => <span key={n} className="mb-int-chip">
          <i aria-hidden="true" style={{ width: 14, height: 0, borderTop: `3px ${LINES[i % LINES.length].dashed ? "dashed" : "solid"} ${LINES[i % LINES.length].color}` }} />
          {n}
          <button type="button" aria-label={`${n} 빼기`} onClick={() => setRemoving(n)}>×</button>
        </span>)}
        <input id="mb-kw" type="search" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="＋ 키워드 담기" />
      </div>
      <div role="group" aria-label="기간" className="mb-seg">
        {PERIODS.map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{d}일</button>)}
      </div>
    </form>

    {names.length === 0 && <div className="mb-empty mb-glass" style={{ padding: 40 }}>
      <strong style={{ fontSize: 18 }}>아직 담은 키워드가 없어요</strong>
      <span className="muted">궁금한 키워드를 담아 두면 매일 현황과 이유를 모아서 보여 드려요.</span>
      {(app.keywords?.length ?? 0) > 0 && <div className="row" style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
        {app.keywords!.slice(0, 4).map((k) => <button key={k.id} type="button" className="mb-legend add" onClick={() => app.toggleInterest(k.name)}>＋ {k.name}</button>)}
      </div>}
    </div>}

    {names.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
      {store.interests.map((it, i) => {
        const s = trend(it.name);
        const today = app.findKeyword(it.name);
        const zone = today?.zone ?? s?.zone ?? "quiet";
        const line = LINES[i % LINES.length];
        return <section key={it.name} className="mb-glass mb-int-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 20, display: "flex", alignItems: "center", gap: 8 }}>
              <i aria-hidden="true" style={{ width: 14, height: 0, borderTop: `3px ${line.dashed ? "dashed" : "solid"} ${line.color}` }} />{it.name}
            </h2>
            <span className="mb-mini" style={{ padding: "3px 10px", borderRadius: 6, fontWeight: 600, background: ZONE_BG[zone], color: zone === "hot" ? "#fff" : ZONE_COLOR[zone] }}>{ZONE_LABEL[zone]}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
            <Mini label="검색 관심도" value={s ? String(s.latest) : s === null ? "—" : "…"} />
            <Mini label="주간 변화" value={s?.weekChange == null ? (s === undefined ? "…" : "—") : `${s.weekChange > 0 ? "+" : ""}${s.weekChange}%`} color={(s?.weekChange ?? 0) >= 0 ? "#3F5BD9" : "#6B6353"} />
            <Mini label="기사" value={today ? today.count.split(" ")[0] : "—"} />
          </div>
          <p style={{ margin: 0, fontSize: 14, flex: 1 }}>{today?.why ?? (s?.weekChange == null ? "데이터를 모으는 중이에요." : s.weekChange >= 20 ? "이번 주 검색이 빠르게 늘었어요." : s.weekChange <= -10 ? "관심이 줄어드는 중이에요." : "큰 변화 없이 비슷하게 가고 있어요.")}</p>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, paddingTop: 12, borderTop: "1px solid var(--color-chip)" }}>
            <span style={{ fontSize: 13, color: "var(--color-sub)" }}>{today ? "오늘 브리핑에 있어요" : `${shortDate(it.at.slice(0, 10))}에 담음`}</span>
            <Link href={`/keyword/${encodeURIComponent(it.name)}`} style={{ fontSize: 13, fontWeight: 600, textDecoration: "none", color: "var(--color-ink)" }}>현황 · 이유 자세히 →</Link>
          </div>
        </section>;
      })}
    </div>}

    {names.length > 0 && <section aria-labelledby="cmp-h" className="mb-glass mb-int-sec">
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "8px 24px", alignItems: "baseline" }}>
        <h2 id="cmp-h" style={{ margin: 0, fontSize: 17 }}>{days === 7 ? "일주일" : days === 30 ? "한 달" : "석 달"} 동안 어떻게 움직였나</h2>
        <span style={{ fontSize: 13, color: "var(--color-sub)" }}>{dates ? `${dates[0]} – ${dates[1]} · ` : ""}네이버 데이터랩</span>
      </div>
      <p style={{ margin: "4px 0 16px", fontSize: 13, color: "var(--color-sub)" }}>키워드마다 기간 중 가장 높은 날을 100으로 맞춘 상대 지표예요. 오르내리는 모양을 견줘 보세요.</p>
      {!firstReady ? <div className="mb-skel" style={{ height: 220 }} /> : <LineChart
        height={220}
        label={`검색 관심도 추이: ${names.map((n) => `${n} ${trend(n)?.latest ?? "—"}`).join(", ")}`}
        dates={dates}
        series={names.map((n, i) => ({ name: n, values: trend(n)?.points.map((p) => p.ratio) ?? [], color: LINES[i % LINES.length].color, dashed: LINES[i % LINES.length].dashed }))}
      />}
      {leader && <p style={{ margin: "14px 0 0", fontSize: 14 }}><b>{leader.n}</b>이(가) 최근 일주일 가장 많이 올랐어요{leader.s!.weekChange != null && ` (${leader.s!.weekChange > 0 ? "+" : ""}${leader.s!.weekChange}%)`}.</p>}
    </section>}

    {current && <Reasons name={current} names={names} onTab={setTab} today={app.findKeyword(current)} onOpen={app.openReader} />}

    <Modal
      open={removing !== null}
      onClose={() => setRemoving(null)}
      confirm
      title={`${removing}를 관심 키워드에서 뺄까요?`}
      actions={<>
        <button type="button" className="button" onClick={() => setRemoving(null)}>취소</button>
        <button type="button" className="button primary" onClick={() => {
          const n = removing!; setRemoving(null);
          actions.toggleInterest(n, "");
          if (store.alerts.includes(n)) actions.toggleAlert(n);
          toast({ kind: "info", message: <><b>{n}</b>를 관심 키워드에서 뺐어요</> });
        }}>빼기</button>
      </>}
    >더 이상 알림이 오지 않아요. 그동안 읽은 글과 메모는 지식 기록에 그대로 남아요.</Modal>
  </main>;
}

function Reasons({ name, names, onTab, today, onOpen }: { name: string; names: string[]; onTab: (n: string) => void; today?: Keyword; onOpen: (k: Keyword, i: number) => void }) {
  const related = useRelated(name);
  const groups = related ? [
    { role: "최근 뉴스", hint: "지금 나오는 이야기", items: related.recent.slice(0, 2), kind: "뉴스" },
    { role: "블로그", hint: "실제로 써 본 이야기", items: related.blog.slice(0, 2), kind: "블로그" },
    { role: "많이 본 기사", hint: "관련도가 높은 글", items: related.news.filter((n) => !related.recent.slice(0, 2).some((r) => r.url === n.url)).slice(0, 2), kind: "뉴스" },
  ].filter((g) => g.items.length) : [];
  const all = groups.flatMap((g) => g.items.map((it) => postOf(it, g.role, g.kind)));
  const kw: Keyword = { id: `int:${name}`, name, zone: today?.zone ?? "hot", count: "", pick3: false, why: "", posts: all };
  return <section aria-labelledby="art-h" className="mb-glass mb-int-sec">
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 6 }}>
      <h2 id="art-h" style={{ margin: 0, fontSize: 20, letterSpacing: "-0.01em" }}>{name}, 왜 이렇게 움직일까?</h2>
      {names.length > 1 && <div role="tablist" aria-label="키워드 선택" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {names.map((n) => <button key={n} role="tab" type="button" aria-selected={n === name} className="mb-tab" onClick={() => onTab(n)}>{n}</button>)}
      </div>}
    </div>
    <p style={{ margin: "0 0 20px", fontSize: 15, maxWidth: 860 }}>{today?.why ?? "최근에 나온 글을 종류별로 모았어요. 짧게 보기로 요약을 먼저 확인해 보세요."}</p>
    {related === undefined && <div className="mb-skel" style={{ height: 140 }} />}
    {related === null && <p className="muted">관련 글을 찾지 못했어요.</p>}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 20 }}>
      {groups.map((g) => <div key={g.role} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h3 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "var(--color-accent)" }}>{g.role} <span style={{ fontWeight: 400, color: "var(--color-sub)" }}>· {g.hint}</span></h3>
        {g.items.map((it) => <article key={it.url} style={{ border: "1px solid var(--color-card-border)", borderRadius: 8, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
          <h4 style={{ margin: 0, fontSize: 16, lineHeight: 1.45 }}>{it.title}</h4>
          {it.description && <p style={{ margin: 0, fontSize: 13, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{it.description}</p>}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, paddingTop: 6 }}>
            <span style={{ fontSize: 12, color: "var(--color-sub)" }}>{g.kind}{it.published_on && ` · ${shortDate(it.published_on)}`}</span>
            <span style={{ display: "flex", gap: 12, fontSize: 13, fontWeight: 600 }}>
              <button type="button" className="text-button" style={{ fontSize: 13 }} onClick={() => onOpen(kw, all.findIndex((p) => p.url === it.url))}>짧게 보기</button>
              <a href={it.url} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>원문 ↗</a>
            </span>
          </div>
        </article>)}
      </div>)}
    </div>
  </section>;
}

function Mini({ label, value, color = "#2A2B7C" }: { label: string; value: string; color?: string }) {
  return <div><div style={{ fontSize: 12, color: "var(--color-sub)" }}>{label}</div><div style={{ fontSize: 20, fontWeight: 700, color }}>{value}</div></div>;
}
