import { createAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import { DEFAULT_LIMITS, JOBS, type JobCtx, type Limits } from "./jobs";

export type Trigger = "schedule" | "manual" | "worker";

async function loadSettings(db: ReturnType<typeof createAdminClient>) {
  const { data } = await db.from("settings").select("key,value").in("key", ["sync.limits", "sync.language"]);
  const map = new Map((data ?? []).map((r: any) => [r.key, r.value]));
  return {
    limits: { ...DEFAULT_LIMITS, ...((map.get("sync.limits") as Partial<Limits>) ?? {}) } as Limits,
    lang: (map.get("sync.language") as string) ?? "en-US",
  };
}

export interface RunResult { job: string; status: "success" | "partial" | "failed"; processed: number; created: number; updated: number; failed: number; error?: string; id?: string }

/** Runs one job, recording a row in sync_jobs. Never throws. */
export async function runJob(jobKey: string, trigger: Trigger = "manual", budgetMs?: number): Promise<RunResult> {
  const fn = JOBS[jobKey];
  if (!fn) return { job: jobKey, status: "failed", processed: 0, created: 0, updated: 0, failed: 0, error: "Unknown job" };
  const db = createAdminClient();
  const { limits, lang } = await loadSettings(db);
  const budget = budgetMs ?? limits.timeBudgetMs;
  const deadline = Date.now() + budget;

  const { data: row } = await db.from("sync_jobs").insert({ job_key: jobKey, trigger }).select("id").single();
  const errors: string[] = [];
  const ctx: JobCtx = {
    db, limits, lang, deadline,
    counters: { processed: 0, created: 0, updated: 0, failed: 0 },
    summary: {}, truncated: false,
    timeLeft: () => deadline - Date.now(),
    fail: async (source, err, context) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (errors.length < 20) errors.push(`${source}: ${msg}`);
      await logger.error(`sync:${jobKey}`, `${source} failed: ${msg}`, context);
    },
  };

  let status: RunResult["status"] = "success";
  let fatal: string | undefined;
  try {
    await fn(ctx);
    if (ctx.counters.failed > 0 || ctx.truncated) status = ctx.counters.processed > 0 || ctx.truncated ? "partial" : "failed";
  } catch (e) {
    status = "failed";
    fatal = e instanceof Error ? e.message : String(e);
    await logger.error(`sync:${jobKey}`, `Job crashed: ${fatal}`);
  }

  const summary = { ...ctx.summary, errors, truncated: ctx.truncated, ...(fatal ? { fatal } : {}) };
  if (row?.id) await db.from("sync_jobs").update({ status, finished_at: new Date().toISOString(), ...ctx.counters, summary }).eq("id", row.id);

  const { data: sched } = await db.from("job_schedules").select("interval_minutes").eq("job_key", jobKey).maybeSingle();
  const interval = sched?.interval_minutes ?? 360;
  // A job that hit its time budget has more work to do: come back in 2 minutes instead of a full interval.
  const nextDelay = ctx.truncated ? 2 * 60000 : interval * 60000;
  await db.from("job_schedules").update({ last_run_at: new Date().toISOString(), next_run_at: new Date(Date.now() + nextDelay).toISOString() }).eq("job_key", jobKey);

  return { job: jobKey, status, ...ctx.counters, error: fatal, id: row?.id };
}

/** Runs every enabled job that is due, oldest first, while time remains. Called by cron / the worker. */
export async function runDueJobs(trigger: Trigger = "schedule", totalBudgetMs = 55000): Promise<RunResult[]> {
  const db = createAdminClient();
  const end = Date.now() + totalBudgetMs;
  const { data: due } = await db.from("job_schedules").select("job_key,next_run_at").eq("enabled", true).or(`next_run_at.is.null,next_run_at.lte.${new Date().toISOString()}`).order("next_run_at", { ascending: true, nullsFirst: true });
  const results: RunResult[] = [];
  for (const j of due ?? []) {
    const left = end - Date.now();
    if (left < 8000) break;
    results.push(await runJob(j.job_key, trigger, Math.min(left - 2000, 50000)));
  }
  return results;
}

/** Lazily imports a title the first time someone opens it (used by detail pages). */
export { importMovie, importTv, importSeason } from "./importers";
