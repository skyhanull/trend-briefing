import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "개발 트렌드 브리핑",
  description: "수집한 개발 글을 한곳에서 확인하세요.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
