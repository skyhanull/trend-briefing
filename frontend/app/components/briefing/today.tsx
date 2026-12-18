"use client";

import { useState } from "react";
import Link from "next/link";
import { DEFAULT_ICON, FIELD_ICON, ZONE_COLOR, ZONE_LABEL, type Keyword } from "../../lib/keywords";
import { ICON, LineIcon, Ring } from "../shell/icons";
import { Topbar } from "../shell/topbar";
import { useRouter } from "next/navigation";
import { useApp } from "../app/context";
import { useStore } from "../../lib/store";
import { dateLabel } from "../../lib/api";
import { addDays, weekDates } from "../../lib/dates";

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];

type Props = {
  loggedIn: boolean;
  dateText: string;
  keywords: Keyword[] | null;
  error: string;
  field: string | null;
  /** 이번 주 월~일 날짜와 그날 '알겠어요' 수 */
  week: { date: string; known: number }[];
  today: string;
  knownIds: string[];
  lastWeekTotal: number;
  selected: string | null;
  onSelect: (id: string) => void;
  onToggle: (k: Keyword) => void;
  onOpenPost: (k: Keyword, index: number) => void;
  onLocked: (feature: string) => void;
  onPerspective: (k: Keyword) => void;
  onInterest: (k: Keyword) => void;
  onRecord: (k: Keyword) => void;
  onEmptyAction: () => void;
  interestNames: string[];
};

/** 시안 ① 오늘의 트렌드 / ② 오늘의 브리핑 */
export function TodayView(p: Props) {
  const [showAll, setShowAll] = useState(false);
  const [nudge, setNudge] = useState(false);

  const visible = (p.keywords ?? []).filter((k) => !p.field || k.fieldId === p.field);
  const ordered = [...visible.filter((k) => !p.knownIds.includes(k.id)), ...visible.filter((k) => p.knownIds.includes(k.id))];
  const rows = showAll ? ordered : ordered.slice(0, 6);
  const cur = visible.find((k) => k.id === p.selected) ?? ordered[0];
  const minutes = Math.max(1, Math.round(visible.length * 2));

  return <>
    <div>
      <h1 className="mb-h1">{p.loggedIn ? "오늘의 브리핑" : "오늘의 트렌드"}</h1>
      <p className="mb-date">{p.dateText}{!p.loggedIn && " · 모두에게 같은 화면이에요"}</p>
    </div>

    {p.loggedIn ? <ol aria-label="이번 주 브리핑 확인" className="mb-week mb-week-glass">
      {p.week.map((d, i) => {
        const isToday = d.date === p.today;
        const past = d.date <= p.today;
        return <li key={d.date} className={isToday ? "today" : undefined} aria-label={`${DAYS[i]}요일 ${Number(d.date.slice(8))}일, ${past ? `${Math.min(d.known, 3)}개 확인` : "아직"}`}>
          <span className="mb-week-day">{DAYS[i]}</span>
          <Ring ratio={Math.min(d.known, 3) / 3} track={past ? "#ECE5D8" : "#F9F6F0"} />
          <span className="mb-week-num">{Number(d.date.slice(8))}</span>
        </li>;
      })}
    </ol> : <div style={{ position: "relative" }}>
      <ol aria-hidden="true" className="mb-week">
        {DAYS.map((d, i) => <li key={d}><span className="mb-week-day">{d}</span><Ring ratio={i < 3 ? 1 : i === 3 ? 0.34 : 0} /><span className="mb-week-num">{15 + i}</span></li>)}
      </ol>
      <button type="button" className="mb-week-lock mb-week-glass" onClick={() => p.onLocked("매일 확인 기록")}>
        <span><LineIcon d={ICON.lock} size={16} width={2.2} />로그인하면 매일 확인한 날이 채워져요</span>
      </button>
    </div>}

    <section aria-labelledby="today-h" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="mb-sec-head">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h2 id="today-h" className="mb-h2">{p.loggedIn ? "오늘" : "키워드"}</h2>
          {visible.length > 0 && <span className="mb-tag-sand">키워드 {visible.length}개 · 약 {minutes}분</span>}
        </div>
        {ordered.length > 6 && <button type="button" className="mb-btn-sand" onClick={() => setShowAll((v) => !v)}>{showAll ? "－ 접기" : "＋ 트렌드 더 보기"}</button>}
      </div>

      {nudge && !p.loggedIn && <div role="status" className="mb-nudge">
        <span style={{ flex: 1, fontSize: 15 }}>‘알겠어요’를 기록하려면 로그인이 필요해요. 기록하면 내 지식 기록에 쌓여요.</span>
        <button type="button" onClick={() => p.onLocked("알겠어요 기록")}>로그인하기</button>
      </div>}

      {p.error && <div className="mb-empty mb-glass"><strong>{p.error}</strong></div>}
      {p.keywords === null && !p.error && [0, 1, 2].map((i) => <div key={i} className="mb-row mb-glass" aria-hidden="true"><span className="mb-icon-box" /><span style={{ flex: 1 }}><span style={{ display: "block", height: 14, width: "40%", background: "var(--color-chip)", borderRadius: 4 }} /><span style={{ display: "block", height: 10, width: "60%", background: "var(--color-chip-light)", borderRadius: 4, marginTop: 8 }} /></span></div>)}
      {p.keywords !== null && !p.error && visible.length === 0 && <div className="mb-empty mb-glass">
        <LineIcon d={ICON.spark} size={36} color="#1A1A1A" width={1.6} />
        <strong style={{ fontSize: 17 }}>{p.field ? "이 분야 키워드가 아직 없어요" : p.loggedIn ? "아직 오늘 브리핑이 만들어지지 않았어요" : "이번 주 트렌드를 모으는 중이에요"}</strong>
        <span className="muted">{p.loggedIn ? "관심 분야를 고르면 매일 07:00에 새 브리핑이 올라와요." : "조금 뒤에 다시 확인해 주세요."}</span>
        {p.loggedIn && !p.field && <button type="button" className="mb-btn-ink" onClick={p.onEmptyAction}>관심 분야 고르기</button>}
      </div>}

      {rows.map((k) => {
        const done = p.knownIds.includes(k.id);
        const on = cur?.id === k.id;
        return <div key={k.id} className={`mb-row mb-glass${on ? " on" : ""}${done ? " done" : ""}`}>
          <button type="button" id={`kw-${k.id}`} className="mb-row-main" aria-pressed={on} onClick={() => p.onSelect(k.id)}>
            <span className="mb-icon-box"><LineIcon d={FIELD_ICON[k.fieldId ?? ""] ?? DEFAULT_ICON} size={24} color="#1A1A1A" width={1.6} /></span>
            <span style={{ minWidth: 0 }}>
              <span className="mb-row-name">{k.name}{k.short && <span className="mb-row-short"> — {k.short}</span>}</span>
              <span className="mb-row-meta">
                <span style={{ color: ZONE_COLOR[k.zone], fontWeight: 600 }}>{ZONE_LABEL[k.zone]}</span> · 기사 {k.count}
                {k.field && <span className="mb-mini">{k.field}</span>}
                {k.pick3 && <span className="mb-mini pick">오늘의 3</span>}
              </span>
            </span>
          </button>
          <button
            type="button"
            className="mb-check"
            aria-pressed={done}
            aria-label={done ? `${k.name} 알겠어요 취소` : `${k.name} 알겠어요`}
            onClick={() => { if (!p.loggedIn) { setNudge(true); return; } p.onToggle(k); }}
          >
            {done && <LineIcon d={ICON.check} size={16} color="#fff" width={3} />}
          </button>
        </div>;
      })}
    </section>
  </>;
}

/** 오른쪽 — 선택한 키워드 상세 · 이번 주 알게 된 키워드 · 더 알아보기 */
export function TodayAside(p: Props) {
  const visible = (p.keywords ?? []).filter((k) => !p.field || k.fieldId === p.field);
  const ordered = [...visible.filter((k) => !p.knownIds.includes(k.id)), ...visible.filter((k) => p.knownIds.includes(k.id))];
  const cur = visible.find((k) => k.id === p.selected) ?? ordered[0];
  return <AsideInner {...p} fallback={cur} />;
}

function AsideInner(p: Props & { fallback?: Keyword }) {
  const k = p.fallback;
  const weekTotal = p.week.reduce((s, d) => s + d.known, 0);
  const diff = weekTotal - p.lastWeekTotal;
  const max = Math.max(3, ...p.week.map((d) => d.known));
  return <aside className="mb-aside">
    {k && <section aria-live="polite" className="mb-card mb-glass">
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
        <span className="mb-detail-icon"><LineIcon d={FIELD_ICON[k.fieldId ?? ""] ?? DEFAULT_ICON} size={32} color="#1A1A1A" width={1.6} /></span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, color: "var(--color-sub)" }}>{k.field && <>{k.field} · </>}<span style={{ color: ZONE_COLOR[k.zone], fontWeight: 600 }}>{ZONE_LABEL[k.zone]}</span></div>
          <h2 className="mb-detail-name">{k.name}</h2>
          {k.def && <p style={{ margin: 0, fontSize: 15 }}>{k.def}</p>}
        </div>
      </div>
      <div className="mb-why"><div className="mb-why-label">왜 지금 화제?</div><p style={{ margin: 0, fontSize: 15, lineHeight: 1.6 }}>{k.why}</p></div>
      {k.posts.length > 0 && <div>
        <div style={{ fontSize: 13, color: "var(--color-sub)", marginBottom: 8 }}>이 순서로 읽어요</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {k.posts.map((po, i) => <button key={po.url} type="button" className="mb-post" aria-haspopup="dialog" onClick={() => p.onOpenPost(k, i)}>
            <span className={i === 0 ? "mb-post-tag first" : "mb-post-tag"}>{po.tag}</span>
            <span className="mb-post-title">{po.title}</span>
            <span style={{ fontSize: 12, color: "var(--color-sub)", whiteSpace: "nowrap" }}>{po.time}</span>
          </button>)}
        </div>
      </div>}
    </section>}

    <section className="mb-card mb-glass" style={{ position: "relative", overflow: "hidden", gap: 0, padding: "22px 24px" }}>
      {!p.loggedIn && <button type="button" className="mb-lock-cover" onClick={() => p.onLocked("지식 기록")}>
        <LineIcon d={ICON.spark} size={44} color="#1A1A1A" width={1.6} />
        <span style={{ fontSize: 17, fontWeight: 800 }}>알게 된 키워드가 여기 쌓여요</span>
        <span style={{ fontSize: 14 }}>로그인하고 첫 기록 시작하기 →</span>
      </button>}
      <div aria-hidden={!p.loggedIn} style={{ fontSize: 14, color: "var(--color-sub)" }}>이번 주 알게 된 키워드</div>
      <div aria-hidden={!p.loggedIn} style={{ display: "flex", alignItems: "baseline", gap: 10, margin: "2px 0 14px" }}>
        <span style={{ fontSize: 44, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.1 }}>{p.loggedIn ? weekTotal : 5}개</span>
        {p.loggedIn && diff !== 0 && <span style={{ fontSize: 14, color: "var(--color-sub)" }}>지난주보다 {diff > 0 ? `+${diff}` : diff}</span>}
      </div>
      <div className="mb-bars" role="img" aria-label={`요일별 알게 된 키워드: ${p.week.map((d, i) => `${DAYS[i]} ${d.known}`).join(", ")}`}>
        {(p.loggedIn ? p.week : DAYS.map((_, i) => ({ date: String(i), known: [1, 2, 2, 1, 0, 0, 0][i] }))).map((d, i) => {
          const isToday = d.date === p.today;
          const past = p.loggedIn ? d.date < p.today : i < 3;
          return <div key={d.date}>
            <i style={{ height: Math.max(8, (d.known / max) * 78), background: isToday ? "#E0C38C" : past ? "#ECE5D8" : "#F4EEE3" }} />
            <span style={{ fontSize: 12, fontWeight: isToday ? 800 : 600, color: isToday ? "var(--color-ink)" : "var(--color-sub)" }}>{DAYS[i]}</span>
          </div>;
        })}
      </div>
    </section>

    {k && <section className="mb-card mb-glass" style={{ padding: "20px 22px", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Link href={`/keyword/${encodeURIComponent(k.name)}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", textDecoration: "none", color: "inherit" }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>{k.name} 더 알아보기</h2>
          <span aria-hidden="true" style={{ color: "var(--color-sub)" }}>›</span>
        </Link>
      </div>
      <div className="mb-more">
        <button type="button" onClick={() => p.onPerspective(k)}><LineIcon d={ICON.compare} size={18} color="#1A1A1A" width={1.6} />관점 비교</button>
        <button type="button" className={p.loggedIn ? undefined : "locked"} onClick={() => p.loggedIn ? p.onInterest(k) : p.onLocked("관심 키워드")}><LineIcon d={p.interestNames.includes(k.name) ? ICON.star : ICON.flask} size={18} color={p.interestNames.includes(k.name) ? "#C9A25A" : "#1A1A1A"} width={1.6} />{p.interestNames.includes(k.name) ? "담은 키워드" : "관심 키워드"}{!p.loggedIn && <span className="sr-only">로그인 필요</span>}</button>
        <button type="button" className={p.loggedIn ? undefined : "locked"} onClick={() => p.loggedIn ? p.onRecord(k) : p.onLocked("기록에 담기")}><LineIcon d={ICON.spark} size={18} color="#1A1A1A" width={1.6} />기록에 담기{!p.loggedIn && <span className="sr-only">로그인 필요</span>}</button>
      </div>
    </section>}
  </aside>;
}

/** ①② 화면 조립 — 컨텍스트와 개인 기록을 묶어서 가운데·오른쪽에 넘김 */
export function TodayPage() {
  const app = useApp();
  const store = useStore();
  const router = useRouter();
  const today = app.today;
  const known = today ? store.known[today] ?? [] : [];
  const prevWeek = today ? weekDates(addDays(today, -7)) : [];
  const props: Props = {
    loggedIn: Boolean(app.user),
    dateText: today ? dateLabel(app.briefing?.briefing_date || today) : "",
    keywords: app.keywords,
    error: app.feedError,
    field: app.field,
    week: (today ? weekDates(today) : []).map((date) => ({ date, known: store.known[date]?.length ?? 0 })),
    today,
    knownIds: known.map((k) => k.id),
    lastWeekTotal: prevWeek.reduce((n, d) => n + (store.known[d]?.length ?? 0), 0),
    selected: app.pick,
    onSelect: app.setPick,
    onToggle: app.toggleKnown,
    onOpenPost: app.openReader,
    onLocked: (f) => app.requireLogin(f),
    onPerspective: (k) => router.push(`/keyword/${encodeURIComponent(k.name)}/perspective`),
    onInterest: (k) => app.toggleInterest(k.name),
    onRecord: (k) => { if (!known.some((e) => e.id === k.id)) app.toggleKnown(k); },
    onEmptyAction: () => router.push("/me"),
    interestNames: store.interests.map((i) => i.name),
  };
  return <>
    <main className="mb-main">
      <Topbar />
      <TodayView {...props} />
    </main>
    <TodayAside {...props} />
  </>;
}
