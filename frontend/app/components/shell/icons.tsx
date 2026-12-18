/** 시안에서 쓴 선 아이콘 (stroke 2 / 1.6) */
export function LineIcon({ d, size = 20, color = "currentColor", width = 2 }: { d: string; size?: number; color?: string; width?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

export const ICON = {
  home: "M3 11l9-7 9 7v9H3z",
  star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z",
  chart: "M4 20V4M4 20h16M8 15l4-4 3 3 5-6",
  book: "M5 4h11l3 3v13H5z M9 10h6M9 14h6",
  lock: "M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  check: "M5 12l5 5 9-10",
  compare: "M3 4h18v16H3zM7 8h10M7 12h10M7 16h6",
  flask: "M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7 15h10",
  spark: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16v4M17 18h4",
  sunrise: "M3 20h18M7 20a5 5 0 0 1 10 0M12 7v4M5 12l1.5 1.5M19 12l-1.5 1.5",
  gear: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
};

/** 진행 링 — 요일 링(r15)과 오늘 목표(r16)에 같이 씀 */
export function Ring({ ratio, r = 15, size = 38, stroke = 4.5, track = "#ECE5D8" }: { ratio: number; r?: number; size?: number; stroke?: number; track?: string }) {
  const c = 2 * Math.PI * r;
  const color = ratio <= 0 ? "transparent" : ratio >= 1 ? "#C9A25A" : "#3F5BD9";
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40">
    <circle cx="20" cy="20" r={r} fill="none" stroke={track} strokeWidth={stroke} />
    <circle cx="20" cy="20" r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(c * Math.min(ratio, 1)).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 20 20)" />
  </svg>;
}
