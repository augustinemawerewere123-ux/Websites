import { NextResponse } from "next/server";
import { searchTitles } from "@/lib/catalog";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { parseKinds, searchQuery } from "@/lib/validators";

export async function GET(req: Request) {
  const rl = await rateLimit(`search:${clientIp(req)}`, 60, 60);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(rl.resetIn) } });
  const parsed = searchQuery.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid parameters" }, { status: 400 });
  const p = parsed.data;
  const r = await searchTitles({ ...p, kinds: parseKinds(p.kinds) });
  return NextResponse.json(r, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
}
