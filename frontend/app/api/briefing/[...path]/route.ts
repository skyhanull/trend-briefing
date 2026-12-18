import { NextRequest, NextResponse } from "next/server";

const session = "briefing_session";
const routes: Record<string, RegExp> = {
  GET: /^(articles(\/\d+)?|topics|news-analysis(\/interest)?|me(\/weekly-report|\/briefings(\/\d{4}-\d{2}-\d{2})?)?|search\/naver(\/(trends|preview))?)$/,
  POST: /^auth\/(register|login|logout)$/,
  PUT: /^me\/(interests|briefings\/\d{4}-\d{2}-\d{2}\/review)$/,
};

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join("/");
  if (!routes[request.method]?.test(path)) return new NextResponse(null, { status: 404 });
  const headers = new Headers({ "Content-Type": "application/json" });
  const token = request.cookies.get(session)?.value;
  if (token) headers.set("Authorization", `Bearer ${token}`);

  try {
    const url = new URL(`/${path}`, process.env.API_BASE_URL ?? "http://127.0.0.1:8000");
    url.search = request.nextUrl.search;
    const upstream = await fetch(url, {
      method: request.method,
      headers,
      body: request.method === "GET" ? undefined : await request.text(),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    if (path === "auth/logout" && upstream.ok) {
      const response = new NextResponse(null, { status: 204 });
      response.cookies.delete(session);
      return response;
    }

    const data = await upstream.json();
    if ((path === "auth/login" || path === "auth/register") && upstream.ok) {
      const response = NextResponse.json({ ok: true }, { status: upstream.status });
      response.cookies.set(session, data.access_token, {
        httpOnly: true, sameSite: "lax", path: "/", maxAge: 7 * 86400,
        secure: process.env.SESSION_COOKIE_SECURE === "true" || request.nextUrl.protocol === "https:",
      });
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    return NextResponse.json(data, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ detail: "서버에 연결할 수 없어요." }, { status: 502 });
  }
}

export { proxy as GET, proxy as POST, proxy as PUT };
