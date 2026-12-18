"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ToastProvider } from "../ui/toast";
import { LoginRequiredModal } from "../ui/overlay";
import { Sidebar } from "../shell/sidebar";
import { Reader } from "../briefing/reader";
import { AppProvider, useApp } from "./context";

/** 사이드바가 있는 모든 화면의 틀 — 글 읽기 창과 로그인 필요 모달도 여기서 한 번만 띄움 */
export function AppShell({ children }: { children: ReactNode }) {
  return <ToastProvider><AppProvider><Frame>{children}</Frame></AppProvider></ToastProvider>;
}

function Frame({ children }: { children: ReactNode }) {
  const { loginFor, closeLogin } = useApp();
  const router = useRouter();
  return <div className="mb-page">
    <div className="mb-wrap">
      <Sidebar />
      {children}
    </div>
    <Reader />
    <LoginRequiredModal
      open={loginFor !== ""}
      feature={loginFor}
      onClose={closeLogin}
      onSignUp={() => { closeLogin(); router.push("/login?mode=join"); }}
      onSignIn={() => { closeLogin(); router.push("/login"); }}
    />
  </div>;
}
