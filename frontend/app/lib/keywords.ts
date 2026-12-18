import { shortDate, type Morning, type NewsReport } from "./api";

/** 오늘 화면의 키워드 한 줄 — 디자인 ①② 의 행과 오른쪽 상세가 쓰는 모양 */
export type Zone = "rise" | "hot" | "quiet" | "cool";
export type Keyword = {
  id: string;
  name: string;
  fieldId?: string;
  field?: string;
  zone: Zone;
  count: string;
  pick3: boolean;
  short?: string;
  def?: string;
  why: string;
  posts: { tag: string; title: string; url: string; time: string }[];
};

export const ZONE_LABEL: Record<Zone, string> = { rise: "떠오르는 중", hot: "지금 대세", quiet: "조용함", cool: "식는 중" };
export const ZONE_COLOR: Record<Zone, string> = { rise: "#3F5BD9", hot: "#2A2B7C", quiet: "#7A5E28", cool: "#6B6353" };
export const ZONE_BG: Record<Zone, string> = { rise: "#E8EDFC", hot: "#2A2B7C", quiet: "#F5EBD6", cool: "#EEEBE6" };

/** 읽을 순서 태그 — 글 종류 정보가 API에 생기면 입문·계기·해설로 바꿀 자리 */
const ORDER_TAGS = ["먼저", "이어서", "더 깊게"];

/** 로그인 후: 내 브리핑 → 키워드 */
export function fromBriefing(briefing: Morning): Keyword[] {
  const list: (Keyword & { score: number })[] = [];
  for (const topic of briefing.topics) {
    for (const issue of [...topic.issues].sort((a, b) => a.rank - b.rank).slice(0, 3)) {
      if (issue.review?.status === "excluded") continue;
      const prev = issue.change?.previous_rank;
      const zone: Zone = prev === undefined ? "hot" : prev === null || prev > issue.rank ? "rise" : prev < issue.rank ? "cool" : "hot";
      const fresh = issue.change?.new_articles ?? 0;
      list.push({
        id: `${topic.id}:${issue.keyword}`,
        name: issue.keyword,
        fieldId: topic.id,
        field: topic.label,
        zone,
        count: fresh ? `${issue.articles.length} (새 글 ${fresh})` : String(issue.articles.length),
        pick3: false,
        def: issue.review?.status === "edited" ? issue.review.summary : issue.ai_summary?.summary,
        why: issue.ai_summary?.why_read ?? `이 분야에서 최근 7일 평균 검색 관심도가 ${issue.rank}위예요.`,
        posts: issue.articles.slice(0, 3).map((a, i) => ({ tag: ORDER_TAGS[i], title: a.title, url: a.url, time: shortDate(a.published_on) })),
        score: issue.interest_score,
      });
    }
  }
  const top = new Set([...list].sort((a, b) => b.score - a.score).slice(0, 3).map((k) => k.id));
  return list.map((k): Keyword => ({
    id: k.id, name: k.name, fieldId: k.fieldId, field: k.field, zone: k.zone, count: k.count,
    pick3: top.has(k.id), def: k.def, why: k.why, posts: k.posts,
  }));
}

/** 로그인 전: 이번 주 뉴스 분석 → 키워드 (모두에게 같은 화면) */
export function fromNews(report: NewsReport): Keyword[] {
  const list = report.keywords.map((k): Keyword => ({
    id: `news:${k.keyword}`,
    name: k.keyword,
    zone: k.change >= 20 ? "rise" : k.change <= -10 ? "cool" : "hot",
    count: `${k.previous}→${k.current}`,
    pick3: false,
    why: k.change >= 0
      ? `이번 주 기사가 ${k.previous}건에서 ${k.current}건으로 늘었어요.`
      : `이번 주 기사가 ${k.previous}건에서 ${k.current}건으로 줄었어요.`,
    posts: k.articles.slice(0, 3).map((a, i) => ({ tag: ORDER_TAGS[i], title: a.title, url: a.url, time: a.domain })),
  }));
  [...list].sort((a, b) => (b.zone === "rise" ? 1 : 0) - (a.zone === "rise" ? 1 : 0)).slice(0, 3).forEach((k) => { k.pick3 = true; });
  return list;
}

/** 분야 아이콘 — 백엔드 topics id 기준 */
export const FIELD_ICON: Record<string, string> = {
  frontend: "M4 5h16v11H4zM2 19h20",
  ai: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16v4M17 18h4",
  "dev-tools": "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z",
  backend: "M4 5h16v5H4zM4 14h16v5H4zM8 7.5h.01M8 16.5h.01",
};
export const DEFAULT_ICON = "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3";
