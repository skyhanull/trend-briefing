"use client";

import { useEffect, useState } from "react";
import { request, shortDate, type Result, type Trend } from "./api";
import type { Zone } from "./keywords";

/** 키워드 하나의 검색 관심도 추이 + 요약 지표 */
export type TrendStat = {
  points: { period: string; ratio: number }[];
  /** 최근 값 (기간 최고 = 100) */
  latest: number;
  /** 최근 7일 평균 vs 그 전 7일 평균 (%) */
  weekChange: number | null;
  zone: Zone;
};

export function trendStat(trend: Trend): TrendStat {
  const pts = trend.points;
  const avg = (xs: { ratio: number }[]) => xs.length ? xs.reduce((s, p) => s + p.ratio, 0) / xs.length : 0;
  const last = pts.slice(-7), prev = pts.slice(-14, -7);
  const a = avg(last), b = avg(prev);
  const weekChange = prev.length && b > 0 ? Math.round(((a - b) / b) * 100) : null;
  const latest = Math.round(pts.at(-1)?.ratio ?? 0);
  const zone: Zone = weekChange === null ? "quiet"
    : weekChange >= 20 ? "rise" : weekChange <= -10 ? "cool" : a >= 50 ? "hot" : "quiet";
  return { points: pts, latest, weekChange, zone };
}

const cache = new Map<string, Promise<TrendStat | null>>();
export function fetchTrend(keyword: string, days: number) {
  const key = `${keyword}|${days}`;
  if (!cache.has(key)) {
    cache.set(key, request<Trend>(`search/naver/trends?q=${encodeURIComponent(keyword)}&days=${days}`)
      .then((t) => t.points.length ? trendStat(t) : null).catch(() => null));
  }
  return cache.get(key)!;
}

/** 여러 키워드의 추이를 한 번에. 값이 오기 전엔 undefined, 실패하면 null */
export function useTrends(keywords: string[], days: number) {
  const [data, setData] = useState<Record<string, TrendStat | null>>({});
  const key = keywords.join("|");
  useEffect(() => {
    let active = true;
    for (const k of keywords) {
      void fetchTrend(k, days).then((stat) => { if (active) setData((d) => ({ ...d, [`${k}|${days}`]: stat })); });
    }
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, days]);
  return (k: string): TrendStat | null | undefined => data[`${k}|${days}`];
}

export const stripTags = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** 키워드 관련 글 — 최신 뉴스 · 블로그 · 관련도 높은 뉴스 */
export type Related = { news: Result[]; recent: Result[]; blog: Result[] };
export function useRelated(keyword: string) {
  const [data, setData] = useState<{ k: string; r: Related | null } | null>(null);
  useEffect(() => {
    let active = true;
    const q = encodeURIComponent(keyword);
    Promise.allSettled([
      request<{ items: Result[] }>(`search/naver?q=${q}&kind=news&sort=sim`),
      request<{ items: Result[] }>(`search/naver?q=${q}&kind=news&sort=date`),
      request<{ items: Result[] }>(`search/naver?q=${q}&kind=blog&sort=sim`),
    ]).then(([a, b, c]) => {
      if (!active) return;
      const pick = (r: PromiseSettledResult<{ items: Result[] }>) => r.status === "fulfilled" ? r.value.items.map((i) => ({ ...i, title: stripTags(i.title), description: stripTags(i.description) })) : [];
      const all = { news: pick(a), recent: pick(b), blog: pick(c) };
      setData({ k: keyword, r: all.news.length + all.recent.length + all.blog.length ? all : null });
    });
    return () => { active = false; };
  }, [keyword]);
  return data?.k === keyword ? data.r : undefined;
}

export function postOf(r: Result, tag: string, kind: string) {
  return { tag, title: r.title, url: r.url, time: `${kind}${r.published_on ? ` · ${shortDate(r.published_on)}` : ""}` };
}
