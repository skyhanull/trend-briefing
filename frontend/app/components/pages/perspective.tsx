"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { shortDate, type Result } from "../../lib/api";
import { ZONE_COLOR, ZONE_LABEL, type Keyword } from "../../lib/keywords";
import { postOf, useRelated } from "../../lib/trend";
import { useApp } from "../app/context";

type Group = { name: string; claim: string; desc: string; evidence: string[]; articles: number[] };
type Analysis = { agree: string[]; split: string[]; groups: Group[] };
const COLORS: [string, string][] = [["#2A2B7C", "#fff"], ["#3F5BD9", "#fff"], ["#D9B877", "#2A2B7C"]];
const memo = new Map<string, Promise<Analysis>>();

function analyze(keyword: string, articles: Result[]) {
  if (!memo.has(keyword)) {
    memo.set(keyword, fetch("/api/briefing/perspective", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keyword, articles: articles.map((a) => ({ title: a.title.slice(0, 300), description: a.description.slice(0, 1000) })) }),
    }).then(async (r) => {
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { memo.delete(keyword); throw new Error(typeof data.detail === "string" ? data.detail : "관점 비교를 만들지 못했어요."); }
      return data as Analysis;
    }));
  }
  return memo.get(keyword)!;
}

/** 시안 ⑤ 관점 비교 */
export function PerspectivePage() {
  const name = decodeURIComponent(useParams<{ name: string }>().name);
  const app = useApp();
  const router = useRouter();
  const today = app.findKeyword(name);
  const related = useRelated(name);
  const [state, setState] = useState<{ k: string; data?: Analysis; error?: string } | null>(null);

  const articles = related ? dedupe([...related.news, ...related.recent]).slice(0, 15) : [];
  useEffect(() => {
    if (!related || articles.length < 3) return;
    let active = true;
    analyze(name, articles).then((data) => { if (active) setState({ k: name, data }); })
      .catch((e: Error) => { if (active) setState({ k: name, error: e.message }); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [related, name]);

  const result = state?.k === name ? state : null;
  const total = articles.length;
  const groups = result?.data?.groups ?? [];
  const openGroup = (g: Group, i: number) => {
    const kw: Keyword = { id: `pv:${name}:${g.name}`, name: `${name} · ${g.name}`, zone: "hot", count: "", pick3: false, why: "", posts: g.articles.map((a) => postOf(articles[a], g.name, "뉴스")) };
    app.openReader(kw, i);
  };

  return <main className="mb-main" style={{ gap: 20, paddingTop: 6 }}>
    <button type="button" className="mb-back" onClick={() => router.back()}>← {name}으로 돌아가기</button>
    <div>
      <div style={{ fontSize: 14, color: "var(--color-sub)" }}>
        {today?.field && <>{today.field} · </>}{today && <><b style={{ color: ZONE_COLOR[today.zone] }}>{ZONE_LABEL[today.zone]}</b> · </>}살펴본 기사 {total || "…"}건
      </div>
      <h1 style={{ margin: "4px 0 0", fontSize: 40, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.2 }}>{name}, 기사들은 어떻게 다뤘나</h1>
      <p style={{ margin: "6px 0 0", fontSize: 16, color: "var(--color-sub)" }}>같은 이야기를 어떤 관점으로 봤는지 묶었어요. 어느 쪽이 맞다고 고르지 않아요.</p>
    </div>

    <section className="mb-glass mb-panel" style={{ gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>관점별 기사 수</h2>
        <span style={{ fontSize: 12, color: "var(--color-sub)" }}>기사 한 건은 가장 가까운 관점 하나로만 묶었어요</span>
      </div>
      {!result && <div role="status"><div className="mb-skel" style={{ height: 44, borderRadius: 10 }} /><p className="muted" style={{ margin: "10px 0 0", fontSize: 13 }}>{related === undefined ? "기사를 모으는 중…" : "AI가 관점을 나누는 중이에요…"}</p></div>}
      {related === null || (related && articles.length < 3) ? <p className="muted" style={{ margin: 0 }}>비교할 기사가 3건보다 적어요. 기사가 더 쌓이면 다시 볼 수 있어요.</p> : null}
      {result?.error && <div className="mb-why" role="alert"><b>{result.error}</b><p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>아래에 모은 기사는 그대로 볼 수 있어요.</p></div>}
      {groups.length > 0 && <>
        <div aria-hidden="true" style={{ display: "flex", height: 44, borderRadius: 10, overflow: "hidden", gap: 3 }}>
          {groups.map((g, i) => <div key={g.name} style={{ flex: g.articles.length, background: COLORS[i][0], color: COLORS[i][1], display: "flex", alignItems: "center", padding: "0 14px", fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden" }}>{g.name} {g.articles.length}</div>)}
        </div>
        <p className="sr-only">{groups.map((g) => `${g.name} ${g.articles.length}건`).join(", ")}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
          {result!.data!.agree.length > 0 && <div style={{ flex: "1 1 280px", background: "#F8F9FE", border: "1px solid var(--color-card-border)", borderRadius: 10, padding: "14px 16px" }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: "var(--color-accent)", marginBottom: 6 }}>다들 동의하는 것</div>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>{result!.data!.agree.map((a) => <li key={a} style={{ marginBottom: 6 }}>{a}</li>)}</ul>
          </div>}
          {result!.data!.split.length > 0 && <div style={{ flex: "1 1 280px", background: "#FBF6EA", border: "1px solid #EFE3C8", borderRadius: 10, padding: "14px 16px" }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: "#7A5E28", marginBottom: 6 }}>갈리는 지점</div>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>{result!.data!.split.map((a) => <li key={a} style={{ marginBottom: 6 }}>{a}</li>)}</ul>
          </div>}
        </div>
      </>}
    </section>

    {groups.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
      {groups.map((g, i) => <section key={g.name} className="mb-glass" style={{ borderRadius: 14, flex: "1 1 280px", minWidth: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
        <div style={{ height: 6, background: COLORS[i][0] }} />
        <div style={{ padding: "20px 22px", display: "flex", flexDirection: "column", gap: 12, flex: 1 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{g.name}</h2>
            <span style={{ fontSize: 13, color: "var(--color-sub)" }}>기사 {g.articles.length}건 · {Math.round(g.articles.length / Math.max(1, total) * 100)}%</span>
          </div>
          <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.45 }}>“{g.claim.replace(/^["“]|["”]$/g, "")}”</div>
          <p style={{ margin: 0, lineHeight: 1.6, fontSize: 14 }}>{g.desc}</p>
          {g.evidence.length > 0 && <div><div style={{ fontSize: 12, fontWeight: 700, color: "var(--color-sub)", marginBottom: 4 }}>근거로 드는 것</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>{g.evidence.slice(0, 3).map((e) => <li key={e} style={{ marginBottom: 4 }}>{e}</li>)}</ul></div>}
          <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--color-sub)" }}>대표 글</div>
            {g.articles.slice(0, 2).map((a, j) => <button key={articles[a].url} type="button" className="mb-rep" aria-haspopup="dialog" onClick={() => openGroup(g, j)}>
              <span style={{ display: "block", fontWeight: 800, fontSize: 14 }}>{articles[a].title}</span>
              <span style={{ fontSize: 12, color: "var(--color-sub)" }}>뉴스{articles[a].published_on && ` · ${shortDate(articles[a].published_on)}`}</span>
            </button>)}
          </div>
        </div>
      </section>)}
    </div>}

    {result?.error && articles.length > 0 && <section className="mb-glass mb-panel">
      <h2 className="mb-panel-h">모은 기사 {articles.length}건</h2>
      {articles.map((a, i) => <button key={a.url} type="button" className="mb-order" onClick={() => app.openReader({ id: `pv:${name}`, name, zone: "hot", count: "", pick3: false, why: "", posts: articles.map((x) => postOf(x, "기사", "뉴스")) }, i)}>
        <span style={{ flex: 1 }}><b>{a.title}</b><span style={{ display: "block", fontSize: 12, color: "var(--color-sub)" }}>{shortDate(a.published_on)}</span></span>
      </button>)}
    </section>}

    <p style={{ margin: 0, fontSize: 12, color: "var(--color-sub)" }}>관점은 기사 제목·설명을 AI가 묶은 것이에요. 매체의 정치 성향이 아니라 글이 무엇에 초점을 두는지로 나눠요.</p>
  </main>;
}

function dedupe(items: Result[]) {
  const seen = new Set<string>();
  return items.filter((i) => !seen.has(i.url) && seen.add(i.url));
}
