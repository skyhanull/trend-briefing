"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/** Esc로 닫기 + 열릴 때 첫 버튼에 포커스 + 닫히면 원래 자리로 포커스 복귀 */
function useOverlay(open: boolean, onClose: () => void, closeOnEsc = true) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const focusable = ref.current?.querySelector<HTMLElement>("[data-autofocus], button, a[href], input, textarea, select");
    focusable?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && closeOnEsc) onCloseRef.current(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, closeOnEsc]);

  return ref;
}

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  /** 되묻기 모달: 바깥 클릭으로 닫지 않고 × 버튼도 없음 */
  confirm?: boolean;
  /** 버튼을 세로로 꽉 채워 쌓기 (로그인 필요 모달) */
  stackActions?: boolean;
  icon?: ReactNode;
};

/** 가운데 모달 — 로그인 필요 · 되돌릴 수 없는 일 되묻기에만 사용 */
export function Modal({ open, onClose, title, children, actions, confirm, stackActions, icon }: ModalProps) {
  const ref = useOverlay(open, onClose);
  const titleId = useId();
  if (!open) return null;
  return <>
    <div className="scrim" aria-hidden="true" />
    <div className="modal-layer" onMouseDown={(event) => { if (!confirm && event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} className="modal" role={confirm ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby={titleId} style={confirm ? { width: 400 } : undefined}>
        {!confirm && <button type="button" className="modal-close" aria-label="닫기" onClick={onClose}>×</button>}
        {icon && <div style={{ width: 44, height: 44, borderRadius: 12, background: "var(--color-accent-soft)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}>{icon}</div>}
        <h2 id={titleId} style={confirm ? { fontSize: 18 } : undefined}>{title}</h2>
        {children && <div className="modal-body">{children}</div>}
        {actions && <div className={stackActions ? "modal-actions stack" : "modal-actions"}>{actions}</div>}
      </div>
    </div>
  </>;
}

type DrawerProps = {
  open: boolean;
  onClose: () => void;
  /** 위쪽: 어디서 왔는지 (예: "전력 반도체 · 읽을 순서 2 / 3") */
  context?: ReactNode;
  label: string;
  children: ReactNode;
  /** 아래 고정 버튼 · 최대 2개 */
  footer?: ReactNode;
  nav?: { onPrev?: () => void; onNext?: () => void };
};

/** 오른쪽 드로어 560px — 글 읽기 · 그때 읽은 글 */
export function Drawer({ open, onClose, context, label, children, footer, nav }: DrawerProps) {
  const ref = useOverlay(open, onClose);
  if (!open) return null;
  return <>
    <div className="scrim" aria-hidden="true" onClick={onClose} />
    <div ref={ref} className="drawer" role="dialog" aria-modal="true" aria-label={label}>
      <div className="drawer-head">
        <span>{context}</span>
        {nav && <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
          <button type="button" className="button icon" aria-label="이전 글" disabled={!nav.onPrev} onClick={nav.onPrev}>‹</button>
          <button type="button" className="button icon" aria-label="다음 글" disabled={!nav.onNext} onClick={nav.onNext}>›</button>
        </span>}
        <button type="button" className="modal-close" aria-label="닫기" onClick={onClose} style={nav ? { marginLeft: 0 } : undefined}>×</button>
      </div>
      <div className="drawer-body">{children}</div>
      {footer && <div className="drawer-foot">{footer}</div>}
    </div>
  </>;
}

export const LockIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
</svg>;

/** 로그인 전 🔒 기능을 눌렀을 때 — 제목만 기능 이름으로 바꿔 씀 */
export function LoginRequiredModal({ open, feature, onClose, onSignUp, onSignIn }: {
  open: boolean; feature: string; onClose: () => void; onSignUp: () => void; onSignIn: () => void;
}) {
  return <Modal
    open={open}
    onClose={onClose}
    icon={<LockIcon />}
    title={`${feature}는 로그인하면 쓸 수 있어요`}
    stackActions
    actions={<>
      <button type="button" className="button primary" onClick={onSignUp}>무료로 시작하기</button>
      <button type="button" className="button" onClick={onSignIn}>이미 계정이 있어요 · 로그인</button>
    </>}
  >
    <ul style={{ margin: "8px 0 0", padding: "14px 16px", listStyle: "none", background: "var(--color-chip-light)", borderRadius: 10, display: "grid", gap: 8, fontSize: 13, color: "var(--color-ink)" }}>
      <li>✓ 내 관심 분야로 매일 아침 브리핑</li>
      <li>✓ 키워드 담기 · 브리핑에 뜨면 알림</li>
      <li>✓ 읽은 글 · 저장한 문장 · 메모 기록</li>
    </ul>
  </Modal>;
}
