import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/ratelimit";
import { createClient } from "@/lib/supabase/server";
import { reportBody } from "@/lib/validators";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "Sign in to report a problem" }, { status: 401 });
  if (!(await rateLimit(`report:${data.user.id}`, 10, 3600)).ok) return NextResponse.json({ error: "Too many reports, try later" }, { status: 429 });
  const body = reportBody.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  const b = body.data;
  const { error } = await supabase.from("reports").insert({ user_id: data.user.id, source_id: b.sourceId?.startsWith("tpl-") ? null : (b.sourceId ?? null), media_type: b.type ?? null, media_id: b.id ?? null, reason: b.reason, message: b.message ?? null });
  if (error) return NextResponse.json({ error: "Could not submit" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
