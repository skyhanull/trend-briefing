import { kstDate } from "./api";

/** 이번 주 월~일 (KST). KST 정오는 UTC로도 같은 날짜라 getUTCDay()가 곧 KST 요일 */
export function weekDates(today: string) {
  const noon = new Date(`${today}T12:00:00+09:00`).getTime();
  const mondayOffset = (new Date(noon).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => kstDate(new Date(noon + (i - mondayOffset) * 86400000)));
}

export function addDays(date: string, n: number) {
  return kstDate(new Date(new Date(`${date}T12:00:00+09:00`).getTime() + n * 86400000));
}

export const DAYS = ["월", "화", "수", "목", "금", "토", "일"];

/** 12.17 (목) */
export function dayLabel(date: string) {
  const d = new Date(`${date}T12:00:00+09:00`);
  return `${date.slice(5, 7)}.${date.slice(8, 10)} (${DAYS[(d.getUTCDay() + 6) % 7]})`;
}
