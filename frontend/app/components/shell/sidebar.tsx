"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { DEFAULT_ICON, FIELD_ICON } from "../../lib/keywords";
import { useStore } from "../../lib/store";
import { useApp } from "../app/context";
import { ICON, LineIcon } from "./icons";

/** 시안 사이드바 — 로그인 전에는 개인 메뉴에 자물쇠, 아래는 가입 카드 */
export function Sidebar() {
  const { user, keywords, topics, field, setField, requireLogin, today } = useApp();
  const store = useStore();
  const pathname = usePathname();
  const router = useRouter();
  const known = today ? store.known[today] ?? [] : [];
  const doneCount = (keywords ?? []).filter((k) => k.pick3 && known.some((e) => e.id === k.id)).length;
  const readCount = Object.keys(store.reads).length + Object.values(store.known).reduce((n, d) => n + d.length, 0);
  const nav: { href: string; label: string; icon: string; personal?: boolean; count?: number }[] = [
    { href: "/", label: user ? "오늘의 브리핑" : "오늘의 트렌드", icon: ICON.home, count: keywords?.length || undefined },
    { href: "/interests", label: "관심 키워드", icon: ICON.star, personal: true, count: store.interests.length || undefined },
    { href: "/map", label: "트렌드 지도", icon: ICON.chart },
    { href: "/knowledge", label: "지식 기록", icon: ICON.book, personal: true, count: readCount || undefined },
  ];
  const fieldTopics = (user ? topics.filter((t) => user.interests.includes(t.id)) : topics.filter((t) => keywords?.some((k) => k.fieldId === t.id)))
    .map((t) => ({ ...t, count: keywords ? keywords.filter((k) => k.fieldId === t.id).length : undefined }));
  const c = 2 * Math.PI * 16;

  return <aside className="mb-side mb-glass">
    <Link href="/" className="mb-logo" onClick={() => setField(null)}>
      <span className="mb-logo-mark"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 30 30"><path d="M4 21a11 11 0 0 1 22 0z" fill="#8FA3E6" /><line x1="2" y1="21.5" x2="28" y2="21.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" /></svg></span>
      모닝 브리핑
    </Link>

    <nav aria-label="메뉴" className="mb-nav">
      {nav.map((item) => {
        const locked = item.personal && !user;
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return <Link
          key={item.href}
          href={item.href}
          className={locked ? "mb-nav-item locked" : "mb-nav-item"}
          aria-current={active ? "page" : undefined}
          onClick={(event) => { if (locked) { event.preventDefault(); requireLogin(item.label); } }}
        >
          <LineIcon d={item.icon} />{item.label}
          {locked ? <><span className="sr-only">로그인 필요</span><span style={{ marginLeft: "auto", display: "flex" }}><LineIcon d={ICON.lock} size={14} width={2.2} /></span></>
            : item.count !== undefined && <span className="mb-nav-count">{item.count}</span>}
        </Link>;
      })}
    </nav>

    {fieldTopics.length > 0 && <div>
      <div className="mb-side-label"><span>{user ? "관심 분야" : "분야별로 보기"}</span>{user && <Link href="/me" aria-label="관심 분야 바꾸기" style={{ color: "inherit", textDecoration: "none" }}>＋</Link>}</div>
      {fieldTopics.map((t) => <button key={t.id} type="button" className="mb-nav-item mb-field" aria-pressed={field === t.id} onClick={() => setField(field === t.id ? null : t.id)}>
        <LineIcon d={FIELD_ICON[t.id] ?? DEFAULT_ICON} color="#1A1A1A" width={1.6} />{t.label}
        {t.count !== undefined && <span className="mb-nav-count">{t.count}</span>}
      </button>)}
    </div>}

    <div className="mb-side-bottom">
      {user ? <>
        <div className="mb-goal">
          <svg aria-hidden="true" width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="none" stroke="#ECE5D8" strokeWidth="5" /><circle cx="20" cy="20" r="16" fill="none" stroke="#3F5BD9" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(c * Math.min(doneCount, 3) / 3).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 20 20)" /></svg>
          <div><div style={{ fontSize: 13, color: "var(--color-sub)" }}>오늘 목표</div><div style={{ fontSize: 16, fontWeight: 800 }}>{Math.min(doneCount, 3)} / 3개 알기</div></div>
        </div>
        <Link href="/me" className="mb-profile" aria-label="내 프로필 · 설정" aria-current={pathname === "/me" ? "page" : undefined}>
          <span className="mb-avatar">{user.email[0]?.toUpperCase()}</span>
          <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis" }}>{user.email.split("@")[0]}</span><span style={{ fontSize: 13, color: "var(--color-sub)" }}>무료 플랜</span></span>
          <span className="mb-gear" title="설정"><LineIcon d={ICON.gear} size={18} color="#6B6353" width={1.8} /></span>
        </Link>
      </> : <div className="mb-join">
        <LineIcon d={ICON.sunrise} size={40} color="#1A1A1A" width={1.6} />
        <div style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.35 }}>내 관심 분야로<br />매일 아침 브리핑 보기</div>
        <div style={{ fontSize: 13, color: "var(--color-sub)" }}>알게 된 키워드도 기록돼요</div>
        <button type="button" className="mb-btn-ink" onClick={() => router.push("/login?mode=join")}>무료로 시작하기</button>
        <button type="button" className="mb-link" onClick={() => router.push("/login")}>이미 계정이 있어요 · 로그인</button>
      </div>}
    </div>
  </aside>;
}
