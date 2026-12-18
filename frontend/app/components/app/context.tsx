"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { kstDate, request, type History, type Morning, type NewsReport, type Topic, type User } from "../../lib/api";
import { fromBriefing, fromNews, type Keyword } from "../../lib/keywords";
import { actions, nowIso, useStore } from "../../lib/store";
import { useToast } from "../ui/toast";

type Reading = { keyword: Keyword; index: number } | null;

type App = {
  ready: boolean;
  user: User | null;
  topics: Topic[];
  history: History[];
  briefing: Morning | null;
  keywords: Keyword[] | null;
  feedError: string;
  /** 마운트 뒤에 채워지는 오늘 날짜(KST). 프리렌더 중엔 "" */
  today: string;
  field: string | null;
  setField: (id: string | null) => void;
  setUser: (user: User | null) => void;
  reloadBriefing: () => void;
  requireLogin: (feature: string, run?: () => void) => void;
  loginFor: string;
  closeLogin: () => void;
  reading: Reading;
  openReader: (keyword: Keyword, index: number) => void;
  setReading: (r: Reading) => void;
  toggleKnown: (k: Keyword) => void;
  toggleInterest: (name: string) => void;
  findKeyword: (name: string) => Keyword | undefined;
  /** 오늘 화면에서 오른쪽에 열어 둔 키워드 */
  pick: string | null;
  setPick: (id: string | null) => void;
};

const Ctx = createContext<App | null>(null);

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp는 AppProvider 안에서만 써요");
  return ctx;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const store = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  const [briefing, setBriefing] = useState<Morning | null>(null);
  const [news, setNews] = useState<NewsReport | null>(null);
  const [feedError, setFeedError] = useState("");
  const [today, setToday] = useState("");
  const [field, setField] = useState<string | null>(null);
  const [loginFor, setLoginFor] = useState("");
  const [reading, setReading] = useState<Reading>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [pick, setPick] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    // 오늘 날짜는 브라우저에서만 계산 (Next 프리렌더에서 현재 시각 사용 금지)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(kstDate());
    void request<Topic[]>("topics").then((data) => { if (active) setTopics(data); }).catch(() => {});
    void request<User>("me").then((data) => { if (active) setUser(data); })
      .catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  // 로그인 후: 내 최신 브리핑 / 로그인 전: 이번 주 뉴스 분석 (모두에게 같은 화면)
  useEffect(() => {
    if (!ready) return;
    let active = true;
    if (user) {
      void request<History[]>("me/briefings").then(async (data) => {
        if (!active) return;
        setHistory(data); setFeedError("");
        if (data.length) {
          const latest = await request<Morning>(`me/briefings/${data[0].briefing_date}`);
          if (active) setBriefing(latest);
        } else setBriefing({ briefing_date: "", topics: [] });
      }).catch(() => { if (active) setFeedError("브리핑을 불러오지 못했어요."); });
    } else {
      void request<NewsReport>("news-analysis").then((data) => { if (active) setNews(data); })
        .catch(() => { if (active) setNews({ week_start: "", week_end: "", keywords: [] }); });
    }
    return () => { active = false; };
  }, [ready, user, reloadKey]);

  const keywords = useMemo<Keyword[] | null>(() => {
    if (!ready) return null;
    if (user) return briefing ? fromBriefing(briefing) : null;
    return news ? fromNews(news) : null;
  }, [ready, user, briefing, news]);

  const requireLogin = useCallback((feature: string, run?: () => void) => {
    if (user) run?.(); else setLoginFor(feature);
  }, [user]);

  const toggleKnown = useCallback((k: Keyword) => {
    if (!today) return;
    const on = actions.toggleKnown(today, { id: k.id, name: k.name, field: k.field, zone: k.zone, def: k.def, why: k.why }, nowIso());
    const ids = new Set((store.known[today] ?? []).map((e) => e.id));
    if (on) ids.add(k.id); else ids.delete(k.id);
    const goal = (keywords ?? []).filter((x) => x.pick3 && ids.has(x.id)).length;
    toast(on
      ? { kind: "success", message: <><b>{k.name}</b> 알겠어요{k.pick3 && ` · 오늘 목표 ${Math.min(goal, 3)} / 3`}</>, action: { label: "되돌리기", onClick: () => actions.toggleKnown(today, { id: k.id, name: k.name, field: k.field, zone: k.zone, def: k.def, why: k.why }, nowIso()) } }
      : { kind: "info", message: <><b>{k.name}</b> 알겠어요를 취소했어요</> });
  }, [today, store.known, keywords, toast]);

  const toggleInterest = useCallback((name: string) => {
    if (!user) { setLoginFor("관심 키워드"); return; }
    const added = actions.toggleInterest(name, nowIso());
    toast(added
      ? { kind: "success", message: <><b>{name}</b>를 관심 키워드에 담았어요</>, action: { label: "되돌리기", onClick: () => actions.toggleInterest(name, nowIso()) } }
      : { kind: "info", message: <><b>{name}</b>를 관심 키워드에서 뺐어요</> });
  }, [user, toast]);

  const findKeyword = useCallback((name: string) => keywords?.find((k) => k.name === name), [keywords]);

  // 페이지를 옮기면 글 읽기 창은 닫음
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReading(null);
  }, [pathname]);

  const value: App = {
    ready, user, topics, history, briefing, keywords, feedError, today, field,
    setField: (id) => { setField(id); if (pathname !== "/") router.push("/"); },
    setUser, reloadBriefing: () => setReloadKey((k) => k + 1),
    requireLogin, loginFor, closeLogin: () => setLoginFor(""),
    reading, openReader: (keyword, index) => setReading({ keyword, index }), setReading,
    toggleKnown, toggleInterest, findKeyword, pick, setPick,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
