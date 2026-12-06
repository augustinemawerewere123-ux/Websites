/** One-off sync from the command line:  npm run sync -- sync_trending sync_anime   (or:  npm run sync -- all) */
import "./env";
import { JOBS } from "../src/lib/jobs-list";
import { runJob } from "../src/lib/sync/runner";

const args = process.argv.slice(2);
const keys = args[0] === "all" || !args.length ? ["sync_trending", "sync_anime", "discover_new", "sync_episodes", "update_ratings"] : args;

(async () => {
  for (const k of keys) {
    if (!JOBS.includes(k)) { console.error(`Unknown job "${k}". Available: ${JOBS.join(", ")}`); process.exit(1); }
    console.log(`▶ ${k}`);
    const r = await runJob(k, "manual", 10 * 60_000);
    console.log(`  ${r.status}: ${r.created} new, ${r.updated} updated, ${r.failed} failed${r.error ? ` — ${r.error}` : ""}`);
  }
  process.exit(0);
})();
