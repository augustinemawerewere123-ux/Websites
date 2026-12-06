import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/ratelimit";
import { createClient } from "@/lib/supabase/server";
import { progressBody } from "@/lib/validators";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if (!(await rateLimit(`progress:${data.user.id}`, 30, 60)).ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  // sendBeacon posts text/plain, so parse manually
  let raw: unknown = null;
  try { raw = JSON.parse((await req.text()) || "null"); } catch { /* invalid JSON */ }
  const body = progressBody.safeParse(raw);
  if (!body.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  const b = body.data;
  const completed = b.duration > 0 && b.progress / b.duration > 0.95;
  const { error } = await supabase.from("watch_history").upsert({
    user_id: data.user.id, media_type: b.type, media_id: b.id, season: b.season, episode: b.episode, title: b.title, poster: b.poster ?? null,
    progress_seconds: Math.floor(b.progress), duration_seconds: Math.floor(b.duration), completed, updated_at: new Date().toISOString(),
  });
  if (error) return NextResponse.json({ error: "Could not save" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
