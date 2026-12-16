import { NextResponse, type NextRequest } from "next/server";

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function proxy(request: NextRequest) {
  if (!request.nextUrl.pathname.startsWith("/api/v1/") || !MUTATION_METHODS.has(request.method)) return NextResponse.next();
  const origin = request.headers.get("origin");
  if (!origin) return NextResponse.next();
  let expectedOrigin: string;
  try { expectedOrigin = process.env.APP_URL ? new URL(process.env.APP_URL).origin : request.nextUrl.origin; }
  catch { return NextResponse.json({ error: "Application origin is misconfigured." }, { status: 500 }); }
  if (origin !== expectedOrigin) return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  return NextResponse.next();
}

export const config = { matcher: "/api/v1/:path*" };
