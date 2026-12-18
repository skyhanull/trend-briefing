"use client";

import { useSyncExternalStore } from "react";
import type { Zone } from "./keywords";

/**
 * 개인 기록 저장소 — 관심 키워드 · 알겠어요 · 읽은 글(저장 문장·메모) · 알림 · 설정.
 * 백엔드 API가 생기기 전까지 브라우저 localStorage에 둠. 화면은 이 모듈만 바라보게 해서
 * 나중에 API로 바꿀 때 여기만 고치면 되게 함.
 */

export type KnownEntry = { id: string; name: string; field?: string; zone: Zone; def?: string; why?: string; at: string };
export type ReadEntry = {
  url: string; title: string; keyword: string; tag?: string; source?: string;
  summary: string[]; saved: number[]; memo: string; done: boolean; firstAt: string; lastAt: string;
};
export type Level = "new" | "some" | "deep";
export type Prefs = {
  /** 분야 id → 익숙한 정도 */
  levels: Record<string, Level>;
  updateHour: string;
  days: "weekdays" | "everyday";
  length: "short" | "normal";
  notify: { morning: boolean; interest: boolean; weekly: boolean };
  channel: "browser" | "push" | "none";
  onboarded: boolean;
};
export type Store = {
  interests: { name: string; at: string }[];
  alerts: string[];
  known: Record<string, KnownEntry[]>;
  reads: Record<string, ReadEntry>;
  prefs: Prefs;
};

const KEY = "mb:store:v1";
const EMPTY: Store = {
  interests: [], alerts: [], known: {}, reads: {},
  prefs: { levels: {}, updateHour: "07:00", days: "weekdays", length: "normal", notify: { morning: true, interest: true, weekly: false }, channel: "browser", onboarded: false },
};

let cache: Store | null = null;
const listeners = new Set<() => void>();

function load(): Store {
  if (cache) return cache;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Store> | null;
    cache = raw ? { ...EMPTY, ...raw, prefs: { ...EMPTY.prefs, ...raw.prefs, notify: { ...EMPTY.prefs.notify, ...raw.prefs?.notify } } } : EMPTY;
  } catch { cache = EMPTY; }
  return cache;
}

export function update(fn: (s: Store) => Store) {
  cache = fn(load());
  try { window.localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* 저장 불가 환경 */ }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === KEY) { cache = null; listener(); } };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

/** 서버 렌더에선 빈 값, 브라우저에선 저장된 값 */
export function useStore(): Store {
  return useSyncExternalStore(subscribe, load, () => EMPTY);
}

// ── 동작 ──
export const actions = {
  toggleInterest(name: string, at: string) {
    let added = false;
    update((s) => {
      const has = s.interests.some((i) => i.name === name);
      added = !has;
      return { ...s, interests: has ? s.interests.filter((i) => i.name !== name) : [...s.interests, { name, at }] };
    });
    return added;
  },
  toggleAlert(name: string) {
    let on = false;
    update((s) => { on = !s.alerts.includes(name); return { ...s, alerts: on ? [...s.alerts, name] : s.alerts.filter((a) => a !== name) }; });
    return on;
  },
  toggleKnown(date: string, entry: Omit<KnownEntry, "at">, at: string) {
    let on = false;
    update((s) => {
      const day = s.known[date] ?? [];
      on = !day.some((k) => k.id === entry.id);
      return { ...s, known: { ...s.known, [date]: on ? [...day, { ...entry, at }] : day.filter((k) => k.id !== entry.id) } };
    });
    return on;
  },
  touchRead(entry: Pick<ReadEntry, "url" | "title" | "keyword" | "tag" | "source">, at: string) {
    update((s) => {
      const prev = s.reads[entry.url];
      return { ...s, reads: { ...s.reads, [entry.url]: prev ? { ...prev, ...entry, lastAt: at } : { ...entry, summary: [], saved: [], memo: "", done: false, firstAt: at, lastAt: at } } };
    });
  },
  patchRead(url: string, patch: Partial<ReadEntry>) {
    update((s) => s.reads[url] ? { ...s, reads: { ...s.reads, [url]: { ...s.reads[url], ...patch } } } : s);
  },
  setPrefs(patch: Partial<Prefs>) {
    update((s) => ({ ...s, prefs: { ...s.prefs, ...patch } }));
  },
};

export function nowIso() { return new Date().toISOString(); }
