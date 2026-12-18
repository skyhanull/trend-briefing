"use client";

/** 시안 차트 — 660×200 viewBox, 25/50/75/100 가로선, 주 키워드는 실선+옅은 면, 비교는 점선 */
export type Series = { name: string; values: number[]; color: string; dashed?: boolean; fill?: boolean };

export function LineChart({ series, height = 200, label, dates }: { series: Series[]; height?: number; label: string; dates?: [string, string] }) {
  const W = 660, H = 200, top = 18.2, bottom = 196;
  const y = (v: number) => bottom - (Math.max(0, Math.min(100, v)) / 100) * (bottom - top) * 0.97;
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${((i / Math.max(1, vals.length - 1)) * W).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  return <div>
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height, display: "block" }} preserveAspectRatio="none">
      {[25, 50, 75, 100].map((g) => <g key={g}>
        <line x1="0" x2={W} y1={y(g)} y2={y(g)} stroke="#ECE5D8" vectorEffect="non-scaling-stroke" />
      </g>)}
      {series.filter((s) => s.fill && s.values.length).map((s) => <path key={`f${s.name}`} d={`${path(s.values)} L${W} ${H} L0 ${H} Z`} fill="#E8EDFC" fillOpacity={0.7} />)}
      {[...series].reverse().map((s) => s.values.length > 0 && <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={s.dashed ? 2.5 : 3} strokeDasharray={s.dashed ? "6 5" : undefined} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
    </svg>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--color-sub)", marginTop: 4 }}>
      <span>{dates?.[0]}</span>
      <span style={{ display: "flex", gap: 10 }}>{[25, 50, 75, 100].map((g) => <span key={g} className="sr-only">{g}</span>)}</span>
      <span>{dates?.[1]}</span>
    </div>
  </div>;
}

/** 작은 추세선 (트렌드 지도 아래 목록용) */
export function Spark({ values, color = "#3F5BD9" }: { values: number[]; color?: string }) {
  if (values.length < 2) return <svg width="80" height="24" aria-hidden="true" />;
  const max = Math.max(...values, 1), min = Math.min(...values);
  const d = values.map((v, i) => `${i ? "L" : "M"}${(i / (values.length - 1) * 80).toFixed(1)} ${(22 - ((v - min) / Math.max(1, max - min)) * 20).toFixed(1)}`).join(" ");
  return <svg width="80" height="24" viewBox="0 0 80 24" aria-hidden="true"><path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
