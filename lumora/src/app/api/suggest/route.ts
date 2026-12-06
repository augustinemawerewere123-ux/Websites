import { NextResponse } from "next/server";
import { suggest } from "@/lib/catalog";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export async function GET(req: Request) {
  const rl = await rateLimit(`suggest:${clientIp(req)}`, 120, 60);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ titles: [], people: [] });
  return NextResponse.json(await suggest(q), { headers: { "Cache-Control": "public, s-maxage=60" } });
}
