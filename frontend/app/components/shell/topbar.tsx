"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { request, shortDate, type Result } from "../../lib/api";
import { DEFAULT_ICON, FIELD_ICON, ZONE_LABEL, type Keyword } from "../../lib/keywords";
import { useStore } from "../../lib/store";
import { useApp } from "../app/context";
import { ICON, LineIcon } from "./icons";

const stripTags = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&quot;/g, "\"").replace(/&amp;/g, "&");

/** 시안 상단 + ③ 검색 드롭다운 — 입력하면 바로 아래 결과, ↑↓ Enter Esc */
export function Topbar() {
  const { user, keywords, openReader, setPick } = useApp();
  const store = useStore();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [articles, setArticles] = useState<{ q: string; items: Result[] } | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); input.current?.focus(); setOpen(true); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const q = query.trim();
  useEffect(() => {
    if (!q) return;
    const timer = window.setTimeout(() => {
      request<{ items: Result[] }>(`search/naver?q=${encodeURIComponent(q)}&kind=news&sort=sim`)
        .then((data) => setArticles({ q, items: data.items.slice(0, 3) }))
        .catch(() => setArticles({ q, items: [] }));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  const lower = q.toLowerCase();
  const fromToday = (keywords ?? []).filter((k) => k.name.toLowerCase().includes(lower));
  const fromInterest = store.interests.filter((i) => i.name.toLowerCase().includes(lower) && !fromToday.some((k) => k.name === i.name));
  type Row = { kind: "kw"; k?: Keyword; name: string; hint: string } | { kind: "art"; item: Result };
  const kwRows: Row[] = q ? [
    ...fromToday.slice(0, 3).map((k): Row => ({ kind: "kw", k, name: k.name, hint: "오늘 브리핑에 있어요" })),
    ...fromInterest.slice(0, 2).map((i): Row => ({ kind: "kw", name: i.name, hint: "관심 키워드" })),
  ] : [];
  if (q && !kwRows.some((r) => r.kind === "kw" && r.name.toLowerCase() === lower)) kwRows.push({ kind: "kw", name: q, hint: "키워드 상세 보기" });
  const artRows: Row[] = articles?.q === q ? articles.items.map((item): Row => ({ kind: "art", item })) : [];
  const rows = [...kwRows, ...artRows];
  const show = open && q.length > 0;

  function choose(row: Row | undefined) {
    if (!row) return;
    setOpen(false); input.current?.blur();
    if (row.kind === "kw") {
      if (row.k) { setPick(row.k.id); setQuery(""); return; }
      router.push(`/keyword/${encodeURIComponent(row.name)}`);
    } else {
      const items = artRows.map((r) => r.kind === "art" ? r.item : null).filter(Boolean) as Result[];
      openReader({
        id: `search:${q}`, name: q, zone: "hot", count: "", pick3: false, why: "",
        posts: items.map((it, i) => ({ tag: ["관련 글", "관련 글", "관련 글"][i], title: stripTags(it.title), url: it.url, time: shortDate(it.published_on) })),
      }, items.indexOf(row.item));
    }
  }

  return <div className="mb-top" style={{ position: "relative", zIndex: show ? 41 : undefined }}>
    {show && <div className="mb-search-scrim" aria-hidden="true" onClick={() => setOpen(false)} />}
    <div style={{ position: "relative", flex: "0 1 520px" }}>
      <form role="search" className="mb-search mb-glass" style={{ width: "100%" }} onSubmit={(event) => { event.preventDefault(); choose(rows[active]); }}>
        <LineIcon d={ICON.search} size={18} color="#6B6353" width={2.2} />
        <label className="sr-only" htmlFor="mb-search">검색</label>
        <input
          id="mb-search" ref={input} type="search" autoComplete="off"
          role="combobox" aria-expanded={show} aria-controls="mb-search-list" aria-activedescendant={show ? `mb-opt-${active}` : undefined}
          value={query}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") { event.preventDefault(); setActive((a) => Math.min(a + 1, rows.length - 1)); }
            if (event.key === "ArrowUp") { event.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (event.key === "Escape") { setOpen(false); input.current?.blur(); }
          }}
          placeholder="키워드, 분야, 기사 검색"
        />
        <span className="mb-kbd">{show ? "Esc" : "⌘K"}</span>
      </form>
      {show && <div className="mb-search-pop">
        <ul id="mb-search-list" role="listbox" aria-label="검색 결과" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          <li role="presentation" className="mb-search-head">키워드 {kwRows.length}</li>
          {kwRows.map((r, i) => r.kind === "kw" && <li key={`k${r.name}`} id={`mb-opt-${i}`} role="option" aria-selected={active === i} className="mb-search-row" onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); choose(r); }}>
            <span className="mb-search-ic"><LineIcon d={FIELD_ICON[r.k?.fieldId ?? ""] ?? DEFAULT_ICON} size={16} color="#1A1A1A" width={1.6} /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ color: active === i ? "var(--color-accent)" : undefined }}>{r.name}</b>
              <span style={{ display: "block", fontSize: 12, color: "var(--color-sub)" }}>{r.k ? <>{r.k.field && `${r.k.field} · `}<span style={{ color: "var(--color-accent)" }}>{ZONE_LABEL[r.k.zone]}</span> · 기사 {r.k.count}</> : r.hint === "관심 키워드" ? "관심 키워드에 담아 둔 키워드" : "검색 관심도 · 관련 기사 보기"}</span>
            </span>
            <span style={{ fontSize: 12, color: active === i ? "var(--color-accent)" : "var(--color-sub)", whiteSpace: "nowrap" }}>{r.hint}{active === i && " ↵"}</span>
          </li>)}
          <li role="presentation" className="mb-search-head">관련 글 {articles?.q === q ? artRows.length : "…"}</li>
          {articles?.q !== q && <li role="presentation" className="mb-search-row" style={{ color: "var(--color-sub)", fontSize: 13 }}>찾는 중…</li>}
          {articles?.q === q && artRows.length === 0 && <li role="presentation" className="mb-search-row" style={{ color: "var(--color-sub)", fontSize: 13 }}>관련 글이 없어요</li>}
          {artRows.map((r, j) => {
            const i = kwRows.length + j;
            return r.kind === "art" && <li key={r.item.url} id={`mb-opt-${i}`} role="option" aria-selected={active === i} className="mb-search-row" onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); choose(r); }}>
              <span className="mb-search-ic"><LineIcon d={ICON.book} size={16} color="#1A1A1A" width={1.6} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{stripTags(r.item.title)}</span>
                <span style={{ fontSize: 12, color: "var(--color-sub)" }}>뉴스{r.item.published_on && ` · ${shortDate(r.item.published_on)}`}</span>
              </span>
            </li>;
          })}
        </ul>
        <div className="mb-search-foot">
          {user ? <Link href="/interests" style={{ color: "var(--color-accent)", fontWeight: 700, textDecoration: "none" }}>관심 키워드 보기 →</Link> : <span />}
          <span>↑↓ 이동 · Enter 열기 · Esc 닫기</span>
        </div>
      </div>}
    </div>
    {user ? <span className="mb-pill mb-glass"><LineIcon d={ICON.clock} size={16} />매일 07:00 업데이트</span>
      : <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Link href="/login" className="mb-btn-plain" style={{ textDecoration: "none" }}>로그인</Link>
        <Link href="/login?mode=join" className="mb-btn-ink" style={{ textDecoration: "none" }}>무료로 시작하기</Link>
      </span>}
  </div>;
}
