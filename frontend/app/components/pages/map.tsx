"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { request, type NewsReport } from "../../lib/api";
import { ZONE_COLOR, ZONE_LABEL, type Zone } from "../../lib/keywords";
import { useStore } from "../../lib/store";
import { useApp } from "../app/context";
import { Spark } from "../charts";

type Dot = { name: string; x: number; y: number; prev: number; cur: number; zone: Zone; daily: number[] };

// 시안 좌표계 — 가로 0·25·50·75·100, 세로 +150%…+20%(경계)…−40%, 네 칸은 같은 크기
const X = (v: number) => v <= 50 ? 68 + (v / 50) * (329 - 68) : 339 + ((v - 50) / 50) * (620 - 339);
const Y = (v: number) => v >= 20 ? 240 - (Math.min(v, 160) - 20) / 130 * (240 - 52) : 248 + (20 - Math.max(v, -45)) / 60 * (464 - 248);
const DOT: Record<Zone, string> = { rise: "#3F5BD9", hot: "#2A2B7C", cool: "#9A9285", quiet: "#D9B877" };
const MIN_ARTICLES = 5;

function zoneOf(x: number, y: number): Zone {
  return y >= 20 ? (x < 50 ? "rise" : "hot") : (x < 50 ? "quiet" : "cool");
}

/** 시안 ⑧ 트렌드 지도 — 이번 주 기사 수 × 지난주 대비 증감, 네 칸 */
export function MapPage() {
  const app = useApp();
  const store = useStore();
  const [report, setReport] = useState<NewsReport | null | undefined>(undefined);
  const [onlyMine, setOnlyMine] = useState(false);
  const [sel, setSel] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    request<NewsReport>("news-analysis")
      .then((r) => { if (active) setReport(r); }).catch(() => { if (active) setReport(null); });
    return () => { active = false; };
  }, []);

  const { dots, fresh } = useMemo(() => {
    const ks = report?.keywords ?? [];
    const max = Math.max(1, ...ks.map((k) => k.current));
    const all = ks.map((k): Dot & { few: boolean } => {
      const x = Math.round(k.current / max * 100), y = k.change;
      return { name: k.keyword, x, y, prev: k.previous, cur: k.current, zone: zoneOf(x, y), daily: (k.daily ?? []).map((d) => d.count), few: k.current < MIN_ARTICLES };
    });
    return { dots: all.filter((d) => !d.few), fresh: all.filter((d) => d.few && d.y > 0) };
  }, [report]);

  const mine = new Set(store.interests.map((i) => i.name));
  const shown = onlyMine ? dots.filter((d) => mine.has(d.name)) : dots;
  const cur = shown.find((d) => d.name === sel) ?? shown.find((d) => d.zone === "rise") ?? shown[0];
  const count = (z: Zone) => shown.filter((d) => d.zone === z).length;
  const r = (d: Dot) => 9 + Math.min(12, Math.sqrt(d.cur) * 1.6);

  return <main className="mb-main" style={{ gap: 20, paddingTop: 6 }}>
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
      <div><h1 className="mb-h1">트렌드 지도</h1>
        <p className="mb-date">지금 뜨는 것, 대세인 것, 식는 것을 한눈에 봐요. 점을 누르면 이유가 열려요.</p></div>
      {report?.week_start && <span className="mb-pill mb-glass" style={{ minHeight: 40 }}>{report.week_start.slice(5).replace("-", ".")} – {report.week_end.slice(5).replace("-", ".")}</span>}
    </div>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      <button type="button" className="mb-filter" aria-pressed={!onlyMine} onClick={() => setOnlyMine(false)}>전체 {dots.length}</button>
      <button type="button" className="mb-filter" aria-pressed={onlyMine} onClick={() => app.requireLogin("관심 키워드만 보기", () => setOnlyMine(true))}>관심 키워드만</button>
    </div>

    <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
      <section className="mb-glass mb-panel" style={{ flex: "999 1 560px", minWidth: 0, padding: "20px 22px", gap: 10 }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
            {(["rise", "hot", "cool", "quiet"] as Zone[]).map((z) => <span key={z} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}><span style={{ width: 10, height: 10, borderRadius: "50%", background: DOT[z] }} />{ZONE_LABEL[z]}</span>)}
          </div>
          <span style={{ fontSize: 12, color: "var(--color-sub)" }}>기준선: 기사 수 50 · 증감 +20% · 점 크기 = 이번 주 기사 수</span>
        </div>
        {report === undefined && <div className="mb-skel" style={{ height: 420 }} />}
        {report === null && <p className="muted">이번 주 분석을 불러오지 못했어요.</p>}
        {report && shown.length === 0 && <p className="muted">{onlyMine ? "담은 키워드 중 이번 주 지도에 오른 게 없어요." : "이번 주 분석이 아직 없어요."}</p>}
        {report && shown.length > 0 && <svg role="img" viewBox="0 0 640 530" style={{ width: "100%", height: "auto", display: "block" }}
          aria-label={`트렌드 지도: 가로는 이번 주 기사 수(가장 많은 키워드 100), 세로는 지난주 대비 기사 증감. ${(["rise", "hot", "cool", "quiet"] as Zone[]).map((z) => `${ZONE_LABEL[z]} ${shown.filter((d) => d.zone === z).map((d) => d.name).join("·") || "없음"}`).join(", ")}`}>
          <defs><filter id="sh" x="-10%" y="-30%" width="120%" height="160%"><feDropShadow dx="0" dy="1" stdDeviation="1.2" floodColor="#2A2B7C" floodOpacity="0.12" /></filter></defs>
          <rect x="56" y="8" width="273" height="232" rx="14" fill="#E6EBFC" /><rect x="339" y="8" width="293" height="232" rx="14" fill="#ECECF7" />
          <rect x="56" y="248" width="273" height="232" rx="14" fill="#FAF6EE" /><rect x="339" y="248" width="293" height="232" rx="14" fill="#F4F1EB" />
          {[25, 75].map((v) => <line key={v} x1={X(v)} y1="16" x2={X(v)} y2="472" stroke="#fff" strokeWidth="1.5" />)}
          {[100, 50, 0, -20].map((v) => <line key={v} x1="64" y1={Y(v)} x2="624" y2={Y(v)} stroke="#fff" strokeWidth="1.5" />)}
          <text x="72" y="34" fontSize="15" fontWeight="800" fill="#3F5BD9">↗ 떠오르는 중 <tspan fontWeight="500">{count("rise")}</tspan></text>
          <text x="616" y="34" textAnchor="end" fontSize="15" fontWeight="800" fill="#2A2B7C">● 지금 대세 <tspan fontWeight="500">{count("hot")}</tspan></text>
          <text x="72" y="274" fontSize="15" fontWeight="800" fill="#7A5E28">조용함 <tspan fontWeight="500">{count("quiet")}</tspan></text>
          <text x="616" y="274" textAnchor="end" fontSize="15" fontWeight="800" fill="#5E5850">↘ 식는 중 <tspan fontWeight="500">{count("cool")}</tspan></text>
          {[0, 25, 50, 75, 100].map((v) => <text key={v} x={v === 50 ? 334 : X(v)} y="498" textAnchor="middle" fontSize="11" fill="#6B6353">{v}</text>)}
          {[150, 100, 50, 0, -20, -40].map((v) => <text key={v} x="50" y={Y(v) + 4} textAnchor="end" fontSize="11" fill="#6B6353">{v > 0 ? `+${v}%` : v < 0 ? `−${-v}%` : "0%"}</text>)}
          <text x="50" y="248" textAnchor="end" fontSize="11" fontWeight="800" fill="#2A2B7C">+20%</text>
          <text x="344" y="524" textAnchor="middle" fontSize="12" fontWeight="700" fill="#6B6353">이번 주 기사 수 (가장 많은 키워드 = 100) →</text>
          <text x="12" y="244" fontSize="12" fontWeight="700" fill="#6B6353" transform="rotate(-90 12 244)" textAnchor="middle">지난주 대비 증감 →</text>
          {shown.map((d) => {
            const cx = X(d.x), cy = Y(d.y), rr = r(d), on = cur?.name === d.name;
            const w = d.name.length * 13 + 18;
            const left = cx + rr + 4 + w > (d.x < 50 ? 329 : 632);
            const lx = left ? cx - rr - 4 - w : cx + rr + 4;
            return <g key={d.name} role="button" tabIndex={0} aria-label={`${d.name}, ${ZONE_LABEL[d.zone]}, 기사 ${d.prev}에서 ${d.cur}`} style={{ cursor: "pointer", outline: "none" }}
              onClick={() => setSel(d.name)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(d.name); } }}>
              <circle cx={cx} cy={cy} r={rr + 7} fill={DOT[d.zone]} fillOpacity="0.18" />
              {on && <circle cx={cx} cy={cy} r={rr + 5} fill="none" stroke="#C9A25A" strokeWidth="3" />}
              <circle cx={cx} cy={cy} r={rr} fill={DOT[d.zone]} stroke="#fff" strokeWidth="2.5" />
              <rect x={lx} y={cy - 12} width={w} height="24" rx="12" fill={on ? "#2A2B7C" : "#fff"} stroke={on ? "none" : "#DDE2F2"} filter="url(#sh)" />
              <text x={lx + w / 2} y={cy + 4} textAnchor="middle" fontSize="13" fontWeight="800" fill={on ? "#fff" : "#2A2B7C"}>{d.name}</text>
            </g>;
          })}
        </svg>}
      </section>

      {cur && <aside className="mb-glass mb-panel" style={{ flex: "1 1 300px", maxWidth: 380, minWidth: 0, padding: 22 }} aria-live="polite">
        <div>
          <div style={{ fontSize: 13, color: "var(--color-sub)" }}><b style={{ color: ZONE_COLOR[cur.zone] }}>{ZONE_LABEL[cur.zone]}</b></div>
          <h2 style={{ margin: "2px 0 0", fontSize: 28, fontWeight: 800, letterSpacing: "-0.02em" }}>{cur.name}</h2>
          {app.findKeyword(cur.name)?.def && <p style={{ margin: "4px 0 0", lineHeight: 1.6 }}>{app.findKeyword(cur.name)!.def}</p>}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          <Tile label="기사 수 (상대)" value={String(cur.x)} />
          <Tile label="지난주 대비" value={`${cur.y > 0 ? "+" : ""}${cur.y}%`} />
          <Tile label="기사" value={`${cur.prev}→${cur.cur}`} />
        </div>
        <div style={{ background: "#F8F9FE", border: "1px solid var(--color-card-border)", borderRadius: 10, padding: "12px 14px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--color-accent)", marginBottom: 4 }}>{cur.zone === "rise" ? "왜 지금 떠올라요?" : cur.zone === "cool" ? "왜 식고 있어요?" : "지금 어떤 상태예요?"}</div>
          <div style={{ lineHeight: 1.6 }}>{app.findKeyword(cur.name)?.why ?? (cur.y >= 0 ? `이번 주 기사가 ${cur.prev}건에서 ${cur.cur}건으로 늘었어요. 자세히 보기에서 계기가 된 글을 확인해 보세요.` : `이번 주 기사가 ${cur.prev}건에서 ${cur.cur}건으로 줄었어요.`)}</div>
        </div>
        <div style={{ marginTop: "auto", display: "flex", gap: 8 }}>
          <Link href={`/keyword/${encodeURIComponent(cur.name)}`} className="mb-btn-ink" style={{ flex: 1 }}>현황·이유 자세히</Link>
          <button type="button" className="mb-btn-line" style={{ minHeight: 44 }} onClick={() => app.toggleInterest(cur.name)}>{mine.has(cur.name) ? "★ 담음" : "☆ 담기"}</button>
        </div>
      </aside>}
    </div>

    {shown.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 20 }}>
      {([["rise", "↗ 떠오르는 중", "아직 작지만 언급이 빠르게 늘어요"], ["hot", "● 지금 대세", "언급이 가장 많아요"], ["cool", "↘ 식는 중", "많았지만 언급이 줄어요"]] as [Zone, string, string][]).map(([z, t, s]) => {
        const list = shown.filter((d) => d.zone === z).sort((a, b) => z === "cool" ? a.y - b.y : b.y - a.y).slice(0, 3);
        return <section key={z} className="mb-glass mb-side-card" style={{ flex: "1 1 260px", minWidth: 0 }}>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: z === "cool" ? "#5E5850" : ZONE_COLOR[z] }}>{t}</h3>
          <p style={{ margin: "2px 0 8px", fontSize: 13, color: "var(--color-sub)" }}>{s}</p>
          {list.length === 0 && <p className="muted" style={{ fontSize: 13, margin: 0, paddingTop: 10, borderTop: "1px solid var(--color-line)" }}>이번 주엔 없어요</p>}
          {list.map((d) => <Link key={d.name} href={`/keyword/${encodeURIComponent(d.name)}`} className="mb-map-row">
            <span><span style={{ display: "block", fontWeight: 800 }}>{d.name}</span><span style={{ fontSize: 12, color: "var(--color-sub)" }}>기사 {d.cur}</span></span>
            <Spark values={d.daily.length > 1 ? d.daily : [d.prev, d.cur]} color={z === "cool" ? "#7A7366" : DOT[z]} />
            <span style={{ textAlign: "right", fontWeight: 800, color: z === "cool" ? "#7A7366" : DOT[z] }}>{d.y > 0 ? "+" : d.y < 0 ? "−" : ""}{Math.abs(d.y)}%</span>
          </Link>)}
        </section>;
      })}
    </div>}

    {fresh.length > 0 && <section className="mb-glass mb-side-card">
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>새로 보이기 시작한 단어</h2>
        <span style={{ fontSize: 13, color: "var(--color-sub)" }}>아직 지도에 올리기엔 기사가 적어요 · {MIN_ARTICLES}건 이상이면 올라가요</span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
        {fresh.map((d) => <span key={d.name} className="mb-fresh">
          <Link href={`/keyword/${encodeURIComponent(d.name)}`} style={{ fontWeight: 800, color: "inherit", textDecoration: "none" }}>{d.name}</Link>
          <span style={{ fontSize: 12, color: "var(--color-sub)" }}>기사 {d.cur}</span>
          <button type="button" onClick={() => app.toggleInterest(d.name)}>{mine.has(d.name) ? "★ 담음" : "☆ 담기"}</button>
        </span>)}
      </div>
    </section>}
  </main>;
}

function Tile({ label, value }: { label: string; value: string }) {
  return <div style={{ background: "var(--color-chip)", borderRadius: 8, padding: "10px 12px" }}>
    <div style={{ fontSize: 12, color: "var(--color-sub)" }}>{label}</div>
    <div style={{ fontSize: 20, fontWeight: 800 }}>{value}</div>
  </div>;
}
