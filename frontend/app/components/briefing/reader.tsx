"use client";

import { useEffect, useState } from "react";
import { request, type AiSummary } from "../../lib/api";
import { actions, nowIso, useStore } from "../../lib/store";
import { useApp } from "../app/context";
import { Drawer } from "../ui/overlay";
import { useToast } from "../ui/toast";

/** 요약을 문장 단위로 — 저장 버튼을 문장마다 붙이려고 */
function sentences(result: AiSummary) {
  return `${result.summary} ${result.why_read}`.split(/(?<=[.!?。]|[요다죠])\s+/).map((s) => s.trim()).filter(Boolean).slice(0, 5);
}

/** 시안 ⑥ 글 읽기 — 요약 문장 저장 · 내 메모(자동 저장) · 다 읽었어요 */
export function Reader() {
  const { reading, setReading, user, requireLogin, toggleKnown, today } = useApp();
  const store = useStore();
  const toast = useToast();
  const keyword = reading?.keyword ?? null;
  const index = reading?.index ?? 0;
  const post = keyword?.posts[index];
  const [state, setState] = useState<{ url: string; lines?: string[]; source?: string; error?: string } | null>(null);
  const saved = post ? store.reads[post.url] : undefined;

  useEffect(() => {
    if (!post || !keyword) return;
    if (user) actions.touchRead({ url: post.url, title: post.title, keyword: keyword.name, tag: post.tag, source: post.time }, nowIso());
    if (saved?.summary.length) return;
    let active = true;
    request<AiSummary>("ai-summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: post.title, url: post.url, description: "" }),
    }).then((result) => {
      if (!active) return;
      const lines = sentences(result);
      setState({ url: post.url, lines, source: result.source });
      if (user) actions.patchRead(post.url, { summary: lines });
    }).catch((error: Error) => { if (active) setState({ url: post.url, error: error.message || "AI 요약을 만들지 못했어요." }); });
    return () => { active = false; };
    // 글이 바뀔 때만 다시 불러옴
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.url]);

  const lines = saved?.summary.length ? saved.summary : state?.url === post?.url ? state?.lines : undefined;
  const error = state?.url === post?.url ? state?.error : undefined;
  const savedIdx = saved?.saved ?? [];
  const memo = saved?.memo ?? "";
  const total = keyword?.posts.length ?? 0;
  const close = () => setReading(null);

  function toggleSentence(i: number) {
    if (!post) return;
    if (!user) { requireLogin("문장 저장"); return; }
    const on = !savedIdx.includes(i);
    actions.patchRead(post.url, { saved: on ? [...savedIdx, i] : savedIdx.filter((x) => x !== i) });
    if (on) toast({ kind: "saved", message: "문장을 저장했어요", action: { label: "되돌리기", onClick: () => actions.patchRead(post.url, { saved: savedIdx }) } });
  }

  function done() {
    if (!post || !keyword) return;
    if (user) actions.patchRead(post.url, { done: true, lastAt: nowIso() });
    if (index < total - 1) { setReading({ keyword, index: index + 1 }); return; }
    close();
    if (user && today && !(store.known[today] ?? []).some((k) => k.id === keyword.id)) toggleKnown(keyword);
    else toast({ kind: "success", message: <><b>{keyword.name}</b> 읽을 글을 다 읽었어요</> });
  }

  return <Drawer
    open={Boolean(post)}
    onClose={close}
    label="글 읽기"
    context={keyword && <>{keyword.name} · 읽을 순서 <b style={{ color: "var(--color-ink)" }}>{index + 1} / {total}</b></>}
    nav={{ onPrev: index > 0 && keyword ? () => setReading({ keyword, index: index - 1 }) : undefined, onNext: index < total - 1 && keyword ? () => setReading({ keyword, index: index + 1 }) : undefined }}
    footer={post && <>
      <a className="mb-btn-ink" style={{ minHeight: 46 }} href={post.url} target="_blank" rel="noreferrer">원문 열기 ↗</a>
      <button type="button" className="mb-btn-line" onClick={done}>{index < total - 1 ? "✓ 다 읽었어요 · 다음 글" : "✓ 다 읽었어요"}</button>
    </>}
  >
    {post && <>
      <div>
        <span className="mb-mini" style={{ fontWeight: 700, color: "var(--color-sub)" }}>{post.tag}</span>
        <h2 style={{ margin: "8px 0 0", fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.35 }}>{post.title}</h2>
        {post.time && <div style={{ marginTop: 6, fontSize: 14, color: "var(--color-sub)" }}>{post.time}</div>}
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-sub)" }}>요약 · 마음에 드는 문장을 저장해요</span>
          {savedIdx.length > 0 && <span style={{ fontSize: 12, color: "var(--color-gold-ink)", fontWeight: 700 }}>★ {savedIdx.length}개 저장됨</span>}
        </div>
        {!lines && !error && <div role="status" className="mb-sentences">{[0, 1, 2].map((i) => <div key={i} className="mb-sentence"><span className="mb-skel" style={{ width: `${80 - i * 12}%` }} /></div>)}<span className="sr-only">AI가 요약하는 중</span></div>}
        {error && <div role="alert" className="mb-sentence" style={{ background: "#FBF6EA" }}><span style={{ flex: 1 }}>{error}<br /><span style={{ fontSize: 13, color: "var(--color-sub)" }}>원문은 그대로 열 수 있어요.</span></span></div>}
        {lines && <ul className="mb-sentences">
          {lines.map((line, i) => {
            const on = savedIdx.includes(i);
            return <li key={i} className="mb-sentence" style={on ? { background: "#FBF6EA" } : undefined}>
              <span style={{ flex: 1, lineHeight: 1.6 }}>{line}</span>
              <button type="button" className="mb-save" aria-pressed={on} aria-label="이 문장 저장" onClick={() => toggleSentence(i)}>{on ? "★ 저장됨" : "☆ 저장"}</button>
            </li>;
          })}
        </ul>}
        {lines && <div style={{ marginTop: 6, fontSize: 12, color: "var(--color-sub)" }}>{(saved || state?.source === "original") ? "원문을 바탕으로 AI가 정리했어요" : "검색 설명을 바탕으로 AI가 정리했어요"}</div>}
      </div>

      <div>
        <label htmlFor="mb-memo" style={{ display: "block", fontSize: 12, fontWeight: 700, color: "var(--color-sub)", marginBottom: 6 }}>내 메모</label>
        <textarea
          id="mb-memo"
          className="mb-memo"
          rows={3}
          maxLength={200}
          value={memo}
          placeholder={user ? "이 글에서 기억하고 싶은 것" : "로그인하면 메모를 남길 수 있어요"}
          readOnly={!user}
          onFocus={() => { if (!user) requireLogin("메모"); }}
          onChange={(event) => actions.patchRead(post.url, { memo: event.target.value })}
        />
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 12, color: "var(--color-sub)" }}>
          <span>{memo ? "✓ 자동 저장됨 · 지식 기록 > 읽은 글에서 다시 볼 수 있어요" : "쓰면 자동으로 저장돼요"}</span><span>{memo.length} / 200</span>
        </div>
      </div>

      <div style={{ padding: "12px 14px", borderRadius: 10, background: "#F8F9FE", border: "1px solid var(--color-card-border)", fontSize: 14, lineHeight: 1.6 }}>
        원문에서 더 읽고 싶으면 새 탭으로 열어요. 돌아오면 이 창이 그대로 있어서 바로 메모할 수 있어요.
      </div>
    </>}
  </Drawer>;
}
