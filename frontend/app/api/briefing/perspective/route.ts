import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { NextRequest, NextResponse } from "next/server";

/** ⑤ 관점 비교 — ai-summary 와 같이 로컬 개발 화면에서만, 로컬 Claude Code로 생성 */
let generating = false;
type Group = { name: string; claim: string; desc: string; evidence: string[]; articles: number[] };

function generate(payload: unknown): Promise<unknown> {
  return new Promise((resolveResult, reject) => {
    const child = spawn("python3", [resolve("..", "scripts", "generate_perspective.py")], {
      stdio: ["pipe", "pipe", "ignore"],
      signal: AbortSignal.timeout(125_000),
    });
    let output = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => { output += chunk; });
    child.stdin.on("error", reject);
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) { reject(new Error("Claude Code failed")); return; }
      try { resolveResult(JSON.parse(output)); } catch (error) { reject(error); }
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

const isText = (v: unknown, max: number) => typeof v === "string" && v.length <= max;

export async function POST(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0];
  if (process.env.NODE_ENV !== "development" || (host !== "localhost" && host !== "127.0.0.1")
    || request.headers.get("origin") !== `http://${request.headers.get("host")}`) {
    return NextResponse.json({ detail: "관점 비교는 로컬 개발 화면에서 사용할 수 있어요." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const articles = Array.isArray(body?.articles) ? body.articles : null;
  if (!isText(body?.keyword, 100) || !articles || articles.length < 3 || articles.length > 20
    || !articles.every((a: { title?: unknown; description?: unknown }) => isText(a?.title, 300) && isText(a?.description, 1000))) {
    return NextResponse.json({ detail: "기사가 3건 이상 있어야 관점을 나눌 수 있어요." }, { status: 400 });
  }
  if (generating) return NextResponse.json({ detail: "다른 분석을 하는 중이에요. 잠시 뒤 다시 시도해 주세요." }, { status: 429 });
  generating = true;
  try {
    const result = await generate({ keyword: body.keyword, articles: articles.map((a: { title: string; description: string }) => ({ title: a.title, description: a.description })) }) as { agree?: unknown; split?: unknown; groups?: Group[] };
    const groups = (Array.isArray(result?.groups) ? result.groups : [])
      .map((g) => ({ ...g, articles: (g.articles ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < articles.length) }))
      .filter((g) => isText(g.name, 40) && isText(g.claim, 200) && g.articles.length > 0);
    if (groups.length < 2) return NextResponse.json({ detail: "관점을 나누지 못했어요. 기사 수가 적거나 내용이 비슷해요." }, { status: 422 });
    return NextResponse.json({
      agree: Array.isArray(result.agree) ? result.agree.filter((s) => isText(s, 200)).slice(0, 3) : [],
      split: Array.isArray(result.split) ? result.split.filter((s) => isText(s, 200)).slice(0, 3) : [],
      groups: groups.slice(0, 3),
    });
  } catch {
    return NextResponse.json({ detail: "관점 비교를 만들지 못했어요. 로컬 Claude Code 로그인 상태를 확인해 주세요." }, { status: 502 });
  } finally {
    generating = false;
  }
}
