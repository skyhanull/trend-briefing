export type Topic = { id: string; label: string };
export type User = { email: string; interests: string[] };
export type Article = { id: number; title: string; url: string; source: string; published_at: string | null };
export type Detail = Article & { content: string; briefing: { summary: string; why_read: string; evidence: string } | null };
export type Result = { title: string; description: string; url: string; published_on: string | null };

export const reviewReasons = {
  insufficient_evidence: "근거 부족",
  factual_error: "사실 오류",
  duplicate: "중복",
  low_relevance: "관련도 낮음",
};
export type ReviewReason = keyof typeof reviewReasons;
export type Review = { reason_code?: ReviewReason | null; status: "approved" | "edited" | "excluded"; summary: string; reason: string };
export type AiSummary = { evidence?: string; summary: string; why_read: string; source: string; source_urls?: string[] };
export type Issue = {
  review?: Review; ai_summary?: AiSummary;
  change?: { previous_rank: number | null; new_articles: number };
  rank: number; keyword: string; interest_score: number; articles: Result[];
};
export type Morning = { briefing_date: string; topics: (Topic & { issues: Issue[] })[] };
export type History = Pick<Morning, "briefing_date">;
export type Trend = { points: { period: string; ratio: number }[] };

/** /news-analysis — 로그인 없이 보는 이번 주 키워드 */
export type NewsKeyword = {
  keyword: string; previous: number; current: number; change: number;
  daily?: { date: string; count: number }[];
  articles: { url: string; title: string; domain: string }[];
};
export type NewsReport = { week_start: string; week_end: string; keywords: NewsKeyword[] };

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/briefing/${path}`, init);
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const messages: Record<number, string> = {
      401: "로그인 정보가 올바르지 않거나 세션이 만료됐어요.",
      404: "아직 저장된 내용이 없어요.",
      409: "이미 가입한 이메일이에요.",
      422: "입력한 내용을 다시 확인해 주세요.",
    };
    throw new Error(messages[response.status] ?? (typeof error.detail === "string" ? error.detail : "요청을 처리하지 못했어요."));
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export function dateLabel(value: string) {
  return new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long", timeZone: "Asia/Seoul" })
    .format(new Date(value.length === 10 ? `${value}T00:00:00+09:00` : value));
}

/** KST 기준 YYYY-MM-DD */
export function kstDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(date);
}

export function shortDate(value: string | null) {
  if (!value) return "";
  const d = value.slice(0, 10).split("-");
  return d.length === 3 ? `${d[1]}.${d[2]}` : value;
}
