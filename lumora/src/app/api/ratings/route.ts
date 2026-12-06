import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/ratelimit";
import { createClient } from "@/lib/supabase/server";
import { ratingBody } from "@/lib/validators";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if (!(await rateLimit(`rating:${data.user.id}`, 30, 60)).ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const body = ratingBody.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  const { error } = await supabase.from("ratings").upsert({ user_id: data.user.id, media_type: body.data.type, media_id: body.data.id, score: body.data.score });
  if (error) return NextResponse.json({ error: "Could not save" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
