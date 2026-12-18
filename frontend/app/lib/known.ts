"use client";

import { useCallback, useEffect, useState } from "react";
import { kstDate } from "./api";

/**
 * '알겠어요' 기록 — 백엔드 API가 생기기 전까지 브라우저에 날짜별로 저장.
 * 키: mb:known:YYYY-MM-DD → 키워드 id 배열
 */
const KEY = (date: string) => `mb:known:${date}`;

function read(date: string): string[] {
  try { return JSON.parse(window.localStorage.getItem(KEY(date)) ?? "[]"); } catch { return []; }
}
function write(date: string, ids: string[]) {
  try { window.localStorage.setItem(KEY(date), JSON.stringify(ids)); } catch { /* 저장 불가 환경은 무시 */ }
}

/** 이번 주 월~일 (KST) */
export function weekDates(today: string) {
  // KST 정오는 UTC로도 같은 날짜라 getUTCDay()가 곧 KST 요일
  const noon = new Date(`${today}T12:00:00+09:00`).getTime();
  const mondayOffset = (new Date(noon).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => kstDate(new Date(noon + (i - mondayOffset) * 86400000)));
}

export function useKnown(enabled: boolean) {
  const [today, setToday] = useState("");
  const [week, setWeek] = useState<Record<string, string[]>>({});
  const [lastWeekTotal, setLastWeekTotal] = useState(0);

  useEffect(() => {
    const t = kstDate();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(t);
    if (!enabled) { setWeek({}); setLastWeekTotal(0); return; }
    const days = weekDates(t);
    const prev = weekDates(kstDate(new Date(new Date(`${t}T12:00:00+09:00`).getTime() - 7 * 86400000)));
    // 브라우저 저장소·현재 날짜는 마운트 뒤에만 읽어요 (Next 프리렌더에서 new Date() 금지)
    setWeek(Object.fromEntries(days.map((d) => [d, read(d)])));
    setLastWeekTotal(prev.reduce((sum, d) => sum + read(d).length, 0));
  }, [enabled]);

  const toggle = useCallback((id: string) => {
    if (!today) return false;
    const current = week[today] ?? [];
    const on = !current.includes(id);
    const next = on ? [...current, id] : current.filter((x) => x !== id);
    write(today, next);
    setWeek((w) => ({ ...w, [today]: next }));
    return on;
  }, [today, week]);

  return { today, week, toggle, todayIds: week[today] ?? [], lastWeekTotal };
}
