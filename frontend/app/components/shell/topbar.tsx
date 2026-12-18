"use client";

import { useEffect, useRef } from "react";
import { ICON, LineIcon } from "./icons";

/** 시안 상단 — 검색(⌘K) + 로그인 전/후 오른쪽 */
export function Topbar({ loggedIn, query, onQuery, onSearch, onJoin }: {
  loggedIn: boolean;
  query: string;
  onQuery: (value: string) => void;
  onSearch: () => void;
  onJoin: (register: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); input.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return <div className="mb-top">
    <form role="search" className="mb-search mb-glass" onSubmit={(event) => { event.preventDefault(); onSearch(); }}>
      <LineIcon d={ICON.search} size={18} color="#6B6353" width={2.2} />
      <label className="sr-only" htmlFor="mb-search">검색</label>
      <input id="mb-search" ref={input} type="search" value={query} onChange={(event) => onQuery(event.target.value)} placeholder="키워드, 분야, 기사 검색" />
      <span className="mb-kbd">⌘K</span>
    </form>
    {loggedIn ? <span className="mb-pill mb-glass"><LineIcon d={ICON.clock} size={16} />매일 07:00 업데이트</span>
      : <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button type="button" className="mb-btn-plain" onClick={() => onJoin(false)}>로그인</button>
        <button type="button" className="mb-btn-ink" onClick={() => onJoin(true)}>무료로 시작하기</button>
      </span>}
  </div>;
}
