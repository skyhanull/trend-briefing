"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/** 토스트 종류 — 공용 컴포넌트 보드 Ⓑ 기준 */
export type ToastKind = "success" | "saved" | "info" | "error";

type ToastInput = {
  kind?: ToastKind;
  message: ReactNode;
  /** 되돌리기 · 보기 · 다시 시도 중 하나만 */
  action?: { label: string; onClick: () => void };
};

type ToastState = ToastInput & { id: number };

const ICON: Record<ToastKind, { mark: string; bg: string; fg: string }> = {
  success: { mark: "✓", bg: "var(--color-gold)", fg: "var(--color-ink)" },
  saved: { mark: "★", bg: "var(--color-accent)", fg: "#fff" },
  info: { mark: "i", bg: "var(--color-mid)", fg: "var(--color-ink)" },
  error: { mark: "!", bg: "var(--color-sand)", fg: "var(--color-ink)" },
};

const ToastContext = createContext<(toast: ToastInput) => void>(() => {});

/** 화면 아래 가운데 · 한 번에 하나 · 4초(실패는 6초) · 마우스를 올리면 멈춤 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [paused, setPaused] = useState(false);
  const seq = useRef(0);

  const show = useCallback((input: ToastInput) => {
    seq.current += 1;
    setPaused(false);
    setToast({ kind: "success", ...input, id: seq.current });
  }, []);

  useEffect(() => {
    if (!toast || paused) return;
    const timer = window.setTimeout(() => setToast(null), toast.kind === "error" ? 6000 : 4000);
    return () => window.clearTimeout(timer);
  }, [toast, paused]);

  const icon = ICON[toast?.kind ?? "success"];

  return <ToastContext.Provider value={show}>
    {children}
    <div className="toast-region">
      {toast && <div
        key={toast.id}
        className="toast"
        role={toast.kind === "error" ? "alert" : "status"}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <span className="toast-icon" aria-hidden="true" style={{ background: icon.bg, color: icon.fg }}>{icon.mark}</span>
        <span>{toast.message}</span>
        {toast.action && <button type="button" className="toast-action" onClick={() => { toast.action?.onClick(); setToast(null); }}>
          {toast.action.label}
        </button>}
        <button type="button" className="toast-close" aria-label="알림 닫기" onClick={() => setToast(null)}>×</button>
      </div>}
    </div>
  </ToastContext.Provider>;
}

export function useToast() {
  return useContext(ToastContext);
}
