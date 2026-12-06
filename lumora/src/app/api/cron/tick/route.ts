import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { hasServiceRole, hasTmdb, serverEnv } from "@/lib/env";
import { runDueJobs } from "@/lib/sync/runner";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

function authorised(req: Request) {
  const { cronSecret } = serverEnv();
  if (!cronSecret || cronSecret === "change-me") return false;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(got), b = Buffer.from(cronSecret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Vercel Cron (sends `Authorization: Bearer $CRON_SECRET`) or any external scheduler hits this. Runs jobs that are due. */
async function handle(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  if (!hasServiceRole() || !hasTmdb()) return NextResponse.json({ error: "Supabase service role and TMDB credentials are required" }, { status: 503 });
  const results = await runDueJobs("schedule", 55000);
  return NextResponse.json({ ran: results.length, results });
}
export const GET = handle;
export const POST = handle;
