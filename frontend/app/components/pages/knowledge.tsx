"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { kstDate } from "../../lib/api";
import { addDays, dayLabel } from "../../lib/dates";
import { ZONE_COLOR, ZONE_LABEL, type Zone } from "../../lib/keywords";
import { actions, useStore, type ReadEntry } from "../../lib/store";
import { useApp } from "../app/context";
import { Drawer } from "../ui/overlay";

type Period = "week" | "month" | "all";
type Status = "known" | "more" | "seen";
const STATUS: Record<Status, { label: string; bg: string; fg: string }> = {
  known: { label: "✓ 알겠어요", bg: "#F5EBD6", fg: "#8A6A2E" },
  more: { label: "더 알고 싶어요", bg: "#E8EDFC", fg: "#3F5BD9" },
  seen: { label: "봤어요", bg: "#F4EEE3", fg: "#6B6353" },
};

type Row = { name: string; date: string; field?: string; then?: Zone; status: Status; def?: string; why?: string; reads: ReadEntry[] };

/** 시안 ⑨⑩ 지식 기록 + ⑪ 그때 읽은 글 */
export function KnowledgePage() {
  const app = useApp();
  const store = useStore();
  const [tab, setTab] = useState<"kw" | "art">("kw");
  const [period, setPeriod] = useState<Period>("month");
  const [filter, setFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [reading, setReading] = useState<{ list: ReadEntry[]; index: number } | null>(null);
  const today = app.today || "";
  const since = !today ? "" : period === "week" ? addDays(today, -6) : period === "month" ? addDays(today, -29) : "0000";

  // ── 키워드 줄 만들기: 알겠어요 기록 + 읽은 글의 키워드 + 관심 키워드 ──
  const reads = Object.values(store.reads).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  const readDate = (r: ReadEntry) => kstDate(new Date(r.firstAt));
  const rows = new Map<string, Row>();
  for (const [date, list] of Object.entries(store.known)) for (const k of list) {
    const prev = rows.get(k.name);
    if (!prev || prev.date < date) rows.set(k.name, { name: k.name, date, field: k.field, then: k.zone, status: "known", def: k.def, why: k.why, reads: [] });
  }
  for (const r of reads) {
    const row = rows.get(r.keyword);
    if (row) row.reads.push(r);
    else rows.set(r.keyword, { name: r.keyword, date: readDate(r), status: store.interests.some((i) => i.name === r.keyword) ? "more" : "seen", reads: [r] });
  }
  for (const i of store.interests) if (!rows.has(i.name)) rows.set(i.name, { name: i.name, date: kstDate(new Date(i.at)), status: "more", reads: [] });
  const allRows = [...rows.values()].filter((r) => r.date >= since).sort((a, b) => b.date.localeCompare(a.date));
  const kwRows = allRows.filter((r) => (filter === "all" || filter === r.status) && (!q || r.name.toLowerCase().includes(q.toLowerCase())));
  const artAll = reads.filter((r) => readDate(r) >= since);
  const artRows = artAll.filter((r) => (filter === "all" || (filter === "marked" ? r.saved.length > 0 || r.memo : r.done)) && (!q || `${r.title} ${r.keyword}`.toLowerCase().includes(q.toLowerCase())));

  // ── 통계 ──
  const knownCount = allRows.filter((r) => r.status === "known").length;
  const days = Object.keys(store.known).filter((d) => (store.known[d]?.length ?? 0) > 0).sort();
  let streak = 0;
  for (let d = today; today && days.includes(d); d = addDays(d, -1)) streak++;
  const first = allRows.at(-1)?.date;
  const fields = Object.entries(allRows.reduce<Record<string, number>>((m, r) => { if (r.field) m[r.field] = (m[r.field] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
  const weeks = today ? [3, 2, 1, 0].map((w) => {
    const end = addDays(today, -7 * w), start = addDays(end, -6);
    const seen = [...rows.values()].filter((r) => r.date >= start && r.date <= end);
    return { label: w === 0 ? "이번 주" : `${w}주 전`, seen: seen.length, known: seen.filter((r) => r.status === "known").length };
  }) : [];
  const wMax = Math.max(1, ...weeks.map((w) => w.seen));
  const changed = allRows.map((r) => ({ r, now: app.findKeyword(r.name)?.zone })).filter((x) => x.r.then && x.now && x.now !== x.r.then).slice(0, 4);

  const groups = (tab === "kw" ? kwRows : artRows).reduce<{ date: string; items: (Row | ReadEntry)[] }[]>((acc, item) => {
    const d = "status" in item ? item.date : readDate(item);
    const g = acc.find((x) => x.date === d);
    if (g) g.items.push(item); else acc.push({ date: d, items: [item] });
    return acc;
  }, []);
  const empty = allRows.length === 0 && artAll.length === 0;

  return <main className="mb-main" style={{ gap: 20, paddingTop: 6 }}>
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
      <div><h1 className="mb-h1">지식 기록</h1>
        <p className="mb-date">그동안 본 트렌드를 다시 볼 수 있어요. 그때 왜 화제였는지, 지금은 어떻게 됐는지까지.</p></div>
      <div role="group" aria-label="기간" className="mb-seg-soft">
        {([["week", "이번 주"], ["month", "이번 달"], ["all", "전체"]] as [Period, string][]).map(([p, l]) => <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)}>{l}</button>)}
      </div>
    </div>

    <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
      <Big label="본 키워드" value={`${allRows.length}개`} sub={first ? `${Number(first.slice(5, 7))}월 ${Number(first.slice(8))}일부터` : "아직 없어요"} />
      <Big label="알겠어요" value={`${knownCount}개`} color="#8A6A2E" sub={allRows.length ? `본 것의 ${Math.round(knownCount / allRows.length * 100)}%` : "—"} />
      <Big label="읽은 글" value={`${artAll.length}편`} color="#3F5BD9" sub={allRows.length ? `키워드당 평균 ${(artAll.length / allRows.length).toFixed(1)}편` : "—"} />
      <Big label="브리핑 확인" value={`${days.filter((d) => d >= since).length}일`} sub={streak ? `연속 ${streak}일째` : "오늘 아직"} />
    </div>

    {empty ? <div className="mb-empty mb-glass" style={{ padding: 40 }}>
      <strong style={{ fontSize: 18 }}>아직 쌓인 기록이 없어요</strong>
      <span className="muted">오늘의 브리핑에서 ‘알겠어요’를 누르거나 글을 읽으면 여기 날짜별로 쌓여요.</span>
      <Link href="/" className="mb-btn-ink">오늘의 브리핑 보기</Link>
    </div> : <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
      <section className="mb-glass" style={{ borderRadius: 14, flex: "999 1 560px", minWidth: 0, padding: "22px 8px 8px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "0 16px 14px" }}>
          <div role="tablist" aria-label="기록 보기" style={{ display: "flex", gap: 4 }}>
            <button role="tab" type="button" aria-selected={tab === "kw"} className="mb-ktab" onClick={() => { setTab("kw"); setFilter("all"); }}>키워드<span>{allRows.length}</span></button>
            <button role="tab" type="button" aria-selected={tab === "art"} className="mb-ktab" onClick={() => { setTab("art"); setFilter("all"); }}>읽은 글<span>{artAll.length}</span></button>
          </div>
          <label className="mb-ksearch"><span className="sr-only">기록에서 찾기</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "kw" ? "기록에서 찾기" : "글 제목·키워드로 찾기"} />
          </label>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "0 16px 14px" }}>
          {(tab === "kw"
            ? [["all", "전체"], ["known", "알겠어요"], ["more", "더 알고 싶어요"], ["seen", "봤어요"]]
            : [["all", `전체 ${artAll.length}`], ["marked", `메모·표시 있음 ${artAll.filter((r) => r.saved.length || r.memo).length}`], ["done", `다 읽은 글 ${artAll.filter((r) => r.done).length}`]]
          ).map(([v, l]) => <button key={v} type="button" className="mb-filter" aria-pressed={filter === v} onClick={() => setFilter(v)}>{l}</button>)}
        </div>

        {groups.length === 0 && <p className="muted" style={{ padding: "8px 16px 20px", margin: 0 }}>조건에 맞는 기록이 없어요.</p>}

        {tab === "kw" && groups.length > 0 && <div role="table" aria-label="본 키워드 기록">
          <div role="row" className="mb-krow head"><span role="columnheader">키워드</span><span role="columnheader">분야</span><span role="columnheader">그때 → 지금</span><span role="columnheader">읽은 글</span><span role="columnheader">내 기록</span><span /></div>
          {groups.map((g) => <Fragment key={g.date}>
            <div className="mb-kdate">{dayLabel(g.date)}{g.date === today && " · 오늘"}</div>
            {(g.items as Row[]).map((r) => {
              const now = app.findKeyword(r.name)?.zone;
              const expanded = open === r.name;
              return <Fragment key={r.name}>
                <button type="button" role="row" className="mb-krow" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : r.name)}>
                  <span role="cell" style={{ fontWeight: 800 }}>{r.name}</span>
                  <span role="cell" style={{ fontSize: 13, color: "var(--color-sub)" }}>{r.field ?? "—"}</span>
                  <span role="cell"><ZoneText z={r.then} /><span style={{ color: "var(--color-sub)" }}> → </span><ZoneText z={now} fallback="오늘 브리핑엔 없음" /></span>
                  <span role="cell" style={{ fontSize: 13, color: "var(--color-sub)" }}>글 {r.reads.length}</span>
                  <span role="cell"><span className="mb-mini" style={{ background: STATUS[r.status].bg, color: STATUS[r.status].fg, fontWeight: 700 }}>{STATUS[r.status].label}</span></span>
                  <span aria-hidden="true" style={{ color: "var(--color-sub)" }}>{expanded ? "▴" : "▾"}</span>
                </button>
                {expanded && <div className="mb-kdetail">
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {r.def && <div><div className="mb-klab">그때 본 뜻</div><div style={{ lineHeight: 1.6 }}>{r.def}</div></div>}
                    {r.why && <div><div className="mb-klab">{dayLabel(r.date).slice(0, 5)}에 왜 화제였나</div><div style={{ lineHeight: 1.6 }}>{r.why}</div></div>}
                    <div style={{ background: "#fff", border: "1px solid var(--color-card-border)", borderRadius: 10, padding: "12px 14px" }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "var(--color-accent)" }}>지금은?</div>
                      <div style={{ lineHeight: 1.6 }}>{now ? (r.then && now !== r.then ? <>{ZONE_LABEL[r.then]}에서 <b>{ZONE_LABEL[now]}</b>가 됐어요.</> : <>여전히 <b>{ZONE_LABEL[now]}</b>예요.</>) : "오늘 브리핑엔 없어요. 상세에서 최근 흐름을 확인해 보세요."}</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <div className="mb-klab">읽은 글 {r.reads.length}</div>
                    {r.reads.length === 0 && <div style={{ fontSize: 13, color: "var(--color-sub)" }}>아직 읽은 글이 없어요.</div>}
                    {r.reads.map((rd, i) => <button key={rd.url} type="button" className="mb-kread" onClick={() => setReading({ list: r.reads, index: i })}>
                      <span style={{ color: rd.done ? "#C9A25A" : "var(--color-line)" }}>✓</span><span style={{ flex: 1, textAlign: "left" }}>{rd.title}</span><span style={{ fontSize: 12, color: "var(--color-sub)" }}>{rd.tag}</span>
                    </button>)}
                    <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                      <Link href={`/keyword/${encodeURIComponent(r.name)}`} className="mb-btn-ink" style={{ minHeight: 38, fontSize: 14 }}>지금 상세 보기</Link>
                    </div>
                  </div>
                </div>}
              </Fragment>;
            })}
          </Fragment>)}
        </div>}

        {tab === "art" && groups.length > 0 && <div aria-label="읽은 글 목록">
          {groups.map((g) => <Fragment key={g.date}>
            <div className="mb-kdate">{dayLabel(g.date)}{g.date === today && " · 오늘"}</div>
            {(g.items as ReadEntry[]).map((rd) => <button key={rd.url} type="button" className="mb-arow" aria-haspopup="dialog" onClick={() => setReading({ list: artRows, index: artRows.indexOf(rd) })}>
              <span className="mb-mini" style={{ textAlign: "center", fontWeight: 700, color: "var(--color-sub)" }}>{rd.tag ?? "글"}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 800, fontSize: 16 }}>{rd.title}</span>
                {rd.summary[0] && <span style={{ display: "block", fontSize: 13, color: "var(--color-sub)", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{rd.summary[0]}</span>}
                <span style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 6, alignItems: "center" }}>
                  <span className="mb-mini" style={{ background: "#fff", border: "1px solid var(--color-card-border)", fontWeight: 700 }}>{rd.keyword}</span>
                  {rd.source && <span style={{ fontSize: 12, color: "var(--color-sub)" }}>{rd.source}</span>}
                  {rd.saved.length > 0 && <span style={{ fontSize: 12, color: "var(--color-gold-ink)", fontWeight: 700 }}>✎ 표시 {rd.saved.length}</span>}
                  {rd.memo && <span style={{ fontSize: 12, color: "var(--color-accent)", fontWeight: 700 }}>✐ 메모</span>}
                </span>
              </span>
              <span style={{ fontSize: 13, color: rd.done ? "var(--color-gold-ink)" : "var(--color-sub)", whiteSpace: "nowrap" }}>{rd.done ? "✓ 다 읽음" : "읽는 중"}</span>
            </button>)}
          </Fragment>)}
        </div>}
      </section>

      <aside style={{ flex: "1 1 300px", maxWidth: 380, minWidth: 0, display: "flex", flexDirection: "column", gap: 20 }}>
        <section className="mb-glass mb-side-card" style={{ padding: 22 }}>
          <h2 style={{ margin: "0 0 4px", fontSize: 17, fontWeight: 800 }}>주별로 보면</h2>
          <div style={{ display: "flex", gap: 14, fontSize: 12, color: "var(--color-sub)", marginBottom: 10 }}>
            <span><i className="mb-sw" style={{ background: "#8FA3E6" }} /> 본 키워드</span><span><i className="mb-sw" style={{ background: "#C9A25A" }} /> 알겠어요</span>
          </div>
          <div role="img" aria-label={`주별 본 키워드와 알겠어요: ${weeks.map((w) => `${w.label} ${w.seen}과 ${w.known}`).join(", ")}`} style={{ display: "flex", gap: 8 }}>
            {weeks.map((w) => <div key={w.label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
              <div style={{ height: 120, width: "100%", display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 4 }}>
                <span title={`본 키워드 ${w.seen}`} style={{ width: 14, height: Math.max(2, w.seen / wMax * 110), background: "#8FA3E6", borderRadius: "3px 3px 0 0" }} />
                <span title={`알겠어요 ${w.known}`} style={{ width: 14, height: Math.max(2, w.known / wMax * 110), background: "#C9A25A", borderRadius: "3px 3px 0 0" }} />
              </div>
              <span style={{ fontSize: 12, color: "var(--color-sub)", whiteSpace: "nowrap" }}>{w.label}</span>
            </div>)}
          </div>
        </section>
        {fields.length > 0 && <section className="mb-glass mb-side-card" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 style={{ margin: "0 0 4px", fontSize: 17, fontWeight: 800 }}>분야별로 본 키워드</h2>
          {fields.map(([f, n], i) => <div key={f} style={{ display: "grid", gridTemplateColumns: "72px 1fr 28px", alignItems: "center", gap: 10, fontSize: 13 }}>
            <span>{f}</span>
            <span style={{ height: 10, borderRadius: 3, background: "var(--color-chip)" }}><span style={{ display: "block", height: "100%", width: `${n / fields[0][1] * 100}%`, background: ["#2A2B7C", "#3F5BD9", "#8FA3E6", "#C9A25A", "#E0C38C"][i % 5], borderRadius: 3 }} /></span>
            <span style={{ textAlign: "right", fontWeight: 700 }}>{n}</span>
          </div>)}
        </section>}
        {changed.length > 0 && <section className="mb-glass mb-side-card" style={{ padding: "22px 22px 12px" }}>
          <h2 style={{ margin: "0 0 4px", fontSize: 17, fontWeight: 800 }}>그때 본 것, 지금은</h2>
          <p style={{ margin: "0 0 6px", fontSize: 13, color: "var(--color-sub)" }}>내가 본 뒤로 상태가 바뀐 키워드예요.</p>
          {changed.map(({ r, now }) => <Link key={r.name} href={`/keyword/${encodeURIComponent(r.name)}`} className="mb-together" style={{ fontWeight: 400 }}>
            <span style={{ fontWeight: 800 }}>{r.name}</span><span><ZoneText z={r.then} /><span style={{ color: "var(--color-sub)" }}> → </span><ZoneText z={now} /></span>
          </Link>)}
        </section>}
      </aside>
    </div>}

    <PastReader state={reading} onChange={setReading} />
  </main>;
}

/** ⑪ 그때 읽은 글 — 저장된 요약 · 표시한 문장 · 메모 · 이 글 이후로 */
function PastReader({ state, onChange }: { state: { list: ReadEntry[]; index: number } | null; onChange: (s: { list: ReadEntry[]; index: number } | null) => void }) {
  const app = useApp();
  const store = useStore();
  const base = state?.list[state.index];
  const rd = base ? store.reads[base.url] ?? base : undefined;
  const now = rd ? app.findKeyword(rd.keyword) : undefined;
  const [editing, setEditing] = useState(false);
  return <Drawer
    open={Boolean(rd)}
    onClose={() => { onChange(null); setEditing(false); }}
    label="그때 읽은 글"
    context={rd && <>{rd.keyword} · {dayLabel(kstDate(new Date(rd.firstAt))).slice(0, 5)}에 읽은 글 <b style={{ color: "var(--color-ink)" }}>{state!.index + 1} / {state!.list.length}</b></>}
    nav={state ? { onPrev: state.index > 0 ? () => onChange({ ...state, index: state.index - 1 }) : undefined, onNext: state.index < state.list.length - 1 ? () => onChange({ ...state, index: state.index + 1 }) : undefined } : undefined}
    footer={rd && <>
      <a className="mb-btn-ink" style={{ minHeight: 46 }} href={rd.url} target="_blank" rel="noreferrer">원문 다시 열기 ↗</a>
      <Link className="mb-btn-line" href={`/keyword/${encodeURIComponent(rd.keyword)}`}>후속 글 보기</Link>
    </>}
  >
    {rd && <>
      <div>
        <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
          {rd.tag && <span className="mb-mini" style={{ fontWeight: 700, color: "var(--color-sub)" }}>{rd.tag}</span>}
          <span className="mb-mini" style={{ fontWeight: 700, background: "#F5EBD6", color: "#8A6A2E" }}>{rd.done ? "✓ " : ""}{dayLabel(kstDate(new Date(rd.lastAt))).slice(0, 5)} 읽음</span>
        </div>
        <h2 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.35 }}>{rd.title}</h2>
        {rd.source && <div style={{ marginTop: 6, fontSize: 14, color: "var(--color-sub)" }}>{rd.source}</div>}
      </div>
      {rd.summary.length > 0 && <div style={{ background: "var(--color-chip)", borderRadius: 10, padding: "16px 18px" }}>
        <div className="mb-klab" style={{ marginBottom: 8 }}>그때 저장된 요약</div>
        <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>{rd.summary.map((s, i) => <li key={i} style={{ marginBottom: 8 }}>{s}</li>)}</ul>
        <div style={{ fontSize: 12, color: "var(--color-sub)" }}>원문을 바탕으로 AI가 정리했어요</div>
      </div>}
      {rd.saved.length > 0 && <div>
        <div className="mb-klab" style={{ marginBottom: 8 }}>내가 표시한 문장</div>
        {rd.saved.map((i) => rd.summary[i] && <blockquote key={i} style={{ margin: "0 0 6px", padding: "12px 16px", borderLeft: "3px solid #C9A25A", background: "#FBF6EA", lineHeight: 1.6, borderRadius: 0 }}>“{rd.summary[i]}”</blockquote>)}
      </div>}
      <div>
        <div className="mb-klab" style={{ marginBottom: 8, display: "flex", justifyContent: "space-between" }}>내 메모<button type="button" className="text-button" style={{ fontSize: 12 }} onClick={() => setEditing(!editing)}>{editing ? "완료" : rd.memo ? "고치기" : "쓰기"}</button></div>
        {editing ? <textarea className="mb-memo" rows={3} maxLength={200} autoFocus value={rd.memo} onChange={(e) => actions.patchRead(rd.url, { memo: e.target.value })} aria-label="내 메모" />
          : <div style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid var(--color-card-border)", lineHeight: 1.6, color: rd.memo ? undefined : "var(--color-sub)" }}>{rd.memo || "남긴 메모가 없어요"}</div>}
      </div>
      <div style={{ padding: "12px 14px", borderRadius: 10, background: "#F8F9FE", border: "1px solid var(--color-card-border)", fontSize: 14, lineHeight: 1.6 }}>
        <b style={{ color: "var(--color-accent)" }}>이 글 이후로</b> {now ? <>{rd.keyword}는 지금 <b>{ZONE_LABEL[now.zone]}</b>이고 오늘 기사 {now.count}건이 묶였어요.</> : <>{rd.keyword}는 오늘 브리핑엔 없어요. 후속 글 보기에서 최근 흐름을 확인해 보세요.</>}
      </div>
    </>}
  </Drawer>;
}

function ZoneText({ z, fallback = "—" }: { z?: Zone; fallback?: string }) {
  return z ? <span style={{ fontSize: 13, fontWeight: 700, color: ZONE_COLOR[z], whiteSpace: "nowrap" }}>{ZONE_LABEL[z]}</span> : <span style={{ fontSize: 13, color: "var(--color-sub)" }}>{fallback}</span>;
}

function Big({ label, value, sub, color = "#2A2B7C" }: { label: string; value: string; sub: string; color?: string }) {
  return <div className="mb-glass" style={{ flex: "1 1 140px", borderRadius: 14, padding: "16px 18px" }}>
    <div style={{ fontSize: 13, color: "var(--color-sub)" }}>{label}</div>
    <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-0.03em", color }}>{value}</div>
    <div style={{ fontSize: 12, color: "var(--color-sub)" }}>{sub}</div>
  </div>;
}
