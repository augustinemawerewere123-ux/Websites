import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit } from "@/lib/ratelimit";
import { createClient } from "@/lib/supabase/server";
import { libraryBody, mediaType } from "@/lib/validators";

const TABLES: Record<string, string> = { watchlist: "watchlists", favourites: "favourites" };

async function ctx(params: Promise<{ list: string }>) {
  const { list } = await params;
  const table = TABLES[list];
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { table, supabase, user: data.user };
}

/** POST adds, DELETE removes. RLS guarantees users can only touch their own rows. */
export async function POST(req: Request, { params }: { params: Promise<{ list: string }> }) {
  const { table, supabase, user } = await ctx(params);
  if (!table) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if (!(await rateLimit(`lib:${user.id}`, 60, 60)).ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const body = libraryBody.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  const { error } = await supabase.from(table).upsert({ user_id: user.id, media_type: body.data.type, media_id: body.data.id, title: body.data.title, poster: body.data.poster ?? null });
  if (error) return NextResponse.json({ error: "Could not save" }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ list: string }> }) {
  const { table, supabase, user } = await ctx(params);
  if (!table) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const body = z.object({ type: mediaType, id: z.number().int().positive() }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  const { error } = await supabase.from(table).delete().eq("user_id", user.id).eq("media_type", body.data.type).eq("media_id", body.data.id);
  if (error) return NextResponse.json({ error: "Could not remove" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
