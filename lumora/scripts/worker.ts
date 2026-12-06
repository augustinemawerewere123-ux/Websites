/**
 * Long-running background worker (alternative to Vercel Cron). Run on any Node host:
 *   npm run worker
 * Every minute it executes whichever jobs are due according to the schedules configured in Admin → Sync.
 */
import "./env";
import { runDueJobs } from "../src/lib/sync/runner";
import { logger } from "../src/lib/logger";

const TICK_MS = 60_000;
let running = false;

async function tick() {
  if (running) return;
  running = true;
  try {
    const res = await runDueJobs("worker", 10 * 60_000);
    if (res.length) console.log(new Date().toISOString(), res.map((r) => `${r.job}:${r.status}`).join(" "));
  } catch (e) {
    await logger.error("worker", `Tick failed: ${(e as Error).message}`);
  } finally { running = false; }
}

console.log("Lumora worker started. Checking schedules every minute. Ctrl+C to stop.");
void tick();
setInterval(tick, TICK_MS);
process.on("SIGTERM", () => process.exit(0));
