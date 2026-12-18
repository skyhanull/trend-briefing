import { Suspense } from "react";
import { AppShell } from "../components/app/shell";

// 사이드바가 주소(usePathname)를 읽어서, 동적 주소(/keyword/[name])에선 Suspense 안에 있어야 해요
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="mb-page" />}><AppShell>{children}</AppShell></Suspense>;
}
