import { NextResponse } from "next/server";
import { lookupJmdict } from "@/lib/jmdict";
import { checkRateLimit } from "@/lib/redis";
import { getClientIp } from "@/lib/security";

export async function GET(req: Request) {
  const ip = getClientIp(req);
  const rate = await checkRateLimit(`dict:rl:v1:${ip}`, 60, 60);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many dictionary lookups. Please slow down." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();

  if (!q || q.length > 60) {
    return NextResponse.json({ query: q, entries: [], cacheHit: false });
  }

  const result = await lookupJmdict(q);
  return NextResponse.json({
    query: q,
    entries: result.entries,
    cacheHit: result.cacheHit,
  });
}
