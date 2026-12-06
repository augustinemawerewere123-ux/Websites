import { NextResponse } from "next/server";
import { z } from "zod";
import { adminOrNull } from "@/lib/auth";
import { hasServiceRole, hasTmdb } from "@/lib/env";
import { JOBS } from "@/lib/sync/jobs";
import { runJob } from "@/lib/sync/runner";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!(await adminOrNull())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!hasServiceRole() || !hasTmdb()) return NextResponse.json({ error: "Configure SUPABASE_SERVICE_ROLE_KEY and TMDB_READ_ACCESS_TOKEN first" }, { status: 503 });
  const body = z.object({ job: z.string().refine((j) => j in JOBS, "Unknown job") }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Unknown job" }, { status: 400 });
  return NextResponse.json(await runJob(body.data.job, "manual", 52000));
}
