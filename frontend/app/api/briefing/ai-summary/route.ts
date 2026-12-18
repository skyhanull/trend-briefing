import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { NextRequest, NextResponse } from "next/server";


let generating = false;

function generate(title: string, excerpt: string): Promise<unknown> {
  return new Promise((resolveResult, reject) => {
    const process = spawn("python3", [resolve("..", "scripts", "generate_briefing.py"), "--stdin"], {
      stdio: ["pipe", "pipe", "ignore"],
      signal: AbortSignal.timeout(125_000),
    });
    let output = "";
    process.stdout.setEncoding("utf8");
    process.stdout.on("data", (chunk: string) => { output += chunk; });
    process.stdin.on("error", reject);
    process.on("error", reject);
    process.on("close", (code) => {
      if (code !== 0) {
        reject(new Error("Claude Code failed"));
        return;
      }
      try { resolveResult(JSON.parse(output)); }
      catch (error) { reject(error); }
    });
    process.stdin.end(JSON.stringify({ title, excerpt }));
  });
}

export async function POST(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0];
  if (process.env.NODE_ENV !== "development" || (host !== "localhost" && host !== "127.0.0.1")
    || request.headers.get("origin") !== `http://${request.headers.get("host")}`) {
    return NextResponse.json({ detail: "AI 요약은 로컬 개발 화면에서 사용할 수 있어요." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.title !== "string" || typeof body.url !== "string" || typeof body.description !== "string"
    || body.title.length > 300 || body.url.length > 2000 || body.description.length > 2000) {
    return NextResponse.json({ detail: "기사 정보를 확인해 주세요." }, { status: 400 });
  }
  if (generating) {
    return NextResponse.json({ detail: "다른 글을 요약 중이에요. 잠시 뒤 다시 시도해 주세요." }, { status: 429 });
  }
  generating = true;
  try {
    const url = new URL("/search/naver/preview", process.env.API_BASE_URL ?? "http://127.0.0.1:8000");
    url.search = new URLSearchParams({ url: body.url, include_context: "true" }).toString();
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) }).catch(() => null);
    const preview = response?.ok ? await response.json().catch(() => null) : null;
    const excerpt = (typeof preview?.context === "string" ? preview.context : body.description).trim();
    if (!excerpt) return NextResponse.json({ detail: "요약할 본문이나 검색 설명이 없어요." }, { status: 422 });

    const result = await generate(body.title, excerpt) as Record<string, unknown> | null;
    const evidence = typeof result?.evidence === "string" ? result.evidence.trim().replace(/\s+/g, " ") : "";
    const unquoted = evidence.replace(/^(?:"(.+)"|“(.+)”)$/, "$1$2").trim();
    if (typeof result?.summary !== "string" || typeof result.why_read !== "string"
      || !unquoted || !excerpt.replace(/\s+/g, " ").includes(unquoted)) {
      return NextResponse.json({ detail: "AI가 제시한 근거를 원문에서 확인하지 못했어요. 다시 시도해 주세요." }, { status: 502 });
    }
    return NextResponse.json({
      summary: result.summary, why_read: result.why_read, source: preview?.context ? "original" : "description",
    });
  } catch {
    return NextResponse.json({ detail: "AI 요약을 만들지 못했어요. 로컬 Claude Code 로그인 상태를 확인해 주세요." }, { status: 502 });
  } finally {
    generating = false;
  }
}
