/** 키워드 상태 — 4가지만. 색 + 기호를 같이 써서 색만으로 구분하지 않음 */
export type KeywordStatus = "rising" | "peak" | "quiet" | "cooling";

const STATUS: Record<KeywordStatus, { label: string; bg: string; fg: string }> = {
  rising: { label: "↗ 떠오르는 중", bg: "var(--color-accent-soft)", fg: "var(--color-accent-ink)" },
  peak: { label: "● 지금 대세", bg: "var(--color-ink)", fg: "#fff" },
  quiet: { label: "조용함", bg: "#F6EBD3", fg: "var(--color-gold-ink)" },
  cooling: { label: "↘ 식는 중", bg: "#EEEBE6", fg: "var(--color-sub)" },
};

export function StatusChip({ status }: { status: KeywordStatus }) {
  const s = STATUS[status];
  return <span className="chip" style={{ background: s.bg, color: s.fg }}>{s.label}</span>;
}

/** 글 종류 태그 — 입문은 포인트, 나머지는 칩 바탕 */
export function ArticleTypeTag({ type }: { type: "입문" | "계기" | "해설" | "사례" | "비교" }) {
  const lead = type === "입문";
  return <span className="chip" style={{ background: lead ? "var(--color-accent-soft)" : "var(--color-chip)", color: lead ? "var(--color-accent-ink)" : "var(--color-sub)" }}>{type}</span>;
}
