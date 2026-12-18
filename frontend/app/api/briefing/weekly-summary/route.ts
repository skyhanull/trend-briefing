import { execFile } from "node:child_process";
import { resolve } from "node:path";

import { NextRequest, NextResponse } from "next/server";

let running = false;

export async function POST(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  if (process.env.NODE_ENV !== "development" || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
    || request.headers.get("origin") !== `http://${host}`) {
    return NextResponse.json({ detail: "AI 요약은 로컬 개발 화면에서 사용할 수 있어요." }, { status: 403 });
  }
  const token = request.cookies.get("briefing_session")?.value;
  if (!token) return NextResponse.json({ detail: "로그인이 필요해요." }, { status: 401 });
  if (running) return NextResponse.json({ detail: "다른 리포트를 요약 중이에요." }, { status: 429 });
  running = true;
  try {
    const url = new URL("/me/weekly-report", process.env.API_BASE_URL ?? "http://127.0.0.1:8000");
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return NextResponse.json({ detail: "리포트에 접근할 수 없어요." }, { status: response.status });
    const report = await response.json();
    const newsMode = request.nextUrl.searchParams.get("kind") === "news";
    const analysisUrl = new URL("/news-analysis", url);
    const analysis = newsMode ? await fetch(analysisUrl, {
      cache: "no-store", signal: AbortSignal.timeout(8000),
    }).then((res) => res.ok ? res.json() : null) : null;
    const sources = newsMode ? [...(analysis?.keywords ?? [])].sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 5).map((issue) => ({
      title: issue.keyword,
      excerpt: `수집 기사 기준 전주 ${issue.previous}건, 지난주 ${issue.current}건, 보도 비중 ${issue.previous_share ?? "미집계"}%에서 ${issue.current_share ?? "미집계"}%. `
        + (analysis.collection?.incomplete_keywords.includes(issue.keyword) ? "수집 범위가 불완전하므로 변화 해석에 주의. " : "")
        + issue.articles.slice(0, 2).map((article: { title: string }) => article.title).join(" / "),
    })) as {title: string; excerpt: string}[] : report.topics.flatMap((topic: { label: string; issues: {
      keyword: string; appearances: number; first_rank: number; last_rank: number;
      reviewed_summary?: string; articles: { title: string; description: string }[];
    }[] }) => topic.issues.map((issue) => ({
      title: `${topic.label} · ${issue.keyword}`,
      excerpt: `TOP 3 등장 ${issue.appearances}일, 처음 ${issue.first_rank}위, 마지막 ${issue.last_rank}위. `
        + (issue.reviewed_summary || issue.articles.slice(0, 3).map((article) => `${article.title}: ${article.description}`).join("\n")),
    }))).slice(0, 18) as { title: string; excerpt: string }[];
    if (!sources.length) return NextResponse.json({ detail: "요약할 이슈가 없어요." }, { status: 422 });
    const output = await new Promise<string>((done, fail) => {
      const child = execFile("python3", [resolve("..", "scripts", "generate_briefing.py"), "--stdin"],
        { timeout: 125_000 }, (error, stdout) => error ? fail(error) : done(stdout));
      child.stdin?.on("error", fail);
      child.stdin?.end(JSON.stringify({ report_type: newsMode ? "weekly news sample; distinguish sample counts from total coverage and avoid claiming causes" : "weekly", sources }));
    });
    const result = JSON.parse(output);
    if (typeof result.summary !== "string" || !result.summary.trim()
      || typeof result.evidence !== "string" || !result.evidence.trim()
      || !sources.some(({ excerpt }) => excerpt.replace(/\s+/g, " ").includes(result.evidence.trim().replace(/\s+/g, " ")))) {
      throw new Error("Invalid weekly summary");
    }
    return NextResponse.json({ summary: result.summary }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ detail: "AI 요약을 만들지 못했어요. 로컬 Claude Code 로그인 상태를 확인해 주세요." }, { status: 502 });
  } finally {
    running = false;
  }
}
