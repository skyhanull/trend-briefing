"use client";

import { useEffect, useState } from "react";
import { request, type AiSummary } from "../../lib/api";
import type { Keyword } from "../../lib/keywords";
import { Drawer } from "../ui/overlay";

/** 시안 ⑥ 글 읽기 — 키워드의 '이 순서로 읽어요'에서 연 글. 열면 AI 요약을 바로 불러옴 */
export function Reader({ keyword, index, onIndex, onClose, onDone }: {
  keyword: Keyword | null;
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  onDone: () => void;
}) {
  const post = keyword?.posts[index];
  const [state, setState] = useState<{ url: string; result?: AiSummary; error?: string } | null>(null);

  useEffect(() => {
    if (!post) return;
    let active = true;
    request<AiSummary>("ai-summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: post.title, url: post.url, description: "" }),
    }).then((result) => { if (active) setState({ url: post.url, result }); })
      .catch((error: Error) => { if (active) setState({ url: post.url, error: error.message || "AI 요약을 만들지 못했어요." }); });
    return () => { active = false; };
  }, [post]);

  const loaded = state?.url === post?.url ? state : null;
  const total = keyword?.posts.length ?? 0;

  return <Drawer
    open={Boolean(post)}
    onClose={onClose}
    label="글 읽기"
    context={keyword && <>{keyword.name} · 읽을 순서 <b style={{ color: "var(--color-ink)" }}>{index + 1} / {total}</b></>}
    nav={{ onPrev: index > 0 ? () => onIndex(index - 1) : undefined, onNext: index < total - 1 ? () => onIndex(index + 1) : undefined }}
    footer={post && <>
      <a className="button primary large" href={post.url} target="_blank" rel="noreferrer">원문 열기 ↗</a>
      <button type="button" className="button large" onClick={onDone}>{index < total - 1 ? "✓ 다 읽었어요 · 다음 글" : "✓ 다 읽었어요"}</button>
    </>}
  >
    {post && <>
      <div>
        <span className="mb-post-tag first">{post.tag}</span>
        <h2 style={{ marginTop: 10 }}>{post.title}</h2>
        {post.time && <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>{post.time}</p>}
      </div>
      {!loaded && <div className="preview" role="status"><small>요약</small><p className="muted">AI가 요약하는 중…</p></div>}
      {loaded?.result && <>
        <div className="preview">
          <small>요약 · {loaded.result.source === "original" ? "원문 기반" : "검색 설명 기반"}</small>
          <p>{loaded.result.summary}</p>
        </div>
        <div><p className="issue-label">읽어볼 이유</p><p style={{ margin: 0 }}>{loaded.result.why_read}</p></div>
        {loaded.result.evidence && <blockquote>{loaded.result.evidence}</blockquote>}
      </>}
      {loaded?.error && <div className="preview" role="alert"><p>{loaded.error}</p><p className="muted" style={{ fontSize: 13 }}>원문은 그대로 열 수 있어요.</p></div>}
      <div style={{ padding: "12px 14px", borderRadius: 10, background: "var(--color-accent-soft)", fontSize: 13, color: "var(--color-accent-ink)" }}>
        원문에서 더 읽고 싶으면 새 탭으로 열어요. 돌아오면 이 창이 그대로 있어요.
      </div>
    </>}
  </Drawer>;
}
