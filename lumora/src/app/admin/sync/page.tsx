import ActionForm from "@/components/admin/ActionForm";
import RunJobButton from "@/components/admin/RunJobButton";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveSchedule } from "../actions";

const when = (d: string | null) => (d ? new Date(d).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" }) : "—");

export default async function SyncPage() {
  const db = createAdminClient();
  const [{ data: schedules }, { data: history }] = await Promise.all([
    db.from("job_schedules").select("*").order("job_key"),
    db.from("sync_jobs").select("*").order("started_at", { ascending: false }).limit(25),
  ]);
  const keys = (schedules ?? []).map((s: any) => s.job_key as string);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="font-display text-3xl font-bold">Sync &amp; schedules</h1><p className="mt-1 text-sm text-muted">Jobs run when due each time <code>/api/cron/tick</code> is called (Vercel Cron, external scheduler, or <code>npm run worker</code>).</p></div>
        <RunJobButton all jobs={["sync_trending", "sync_anime", "discover_new", "sync_episodes", "update_ratings"]} label="Run core jobs" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {(schedules ?? []).map((s: any) => (
          <article key={s.job_key} className="rounded-2xl border border-line bg-surface/70 p-5">
            <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">{s.label}</h2><p className="mt-1 text-sm text-muted">{s.description}</p></div><RunJobButton job={s.job_key} /></div>
            <p className="mt-3 text-xs text-muted">Last run: {when(s.last_run_at)} · Next: {s.enabled ? when(s.next_run_at) : "disabled"}</p>
            <ActionForm action={saveSchedule} className="mt-4 flex flex-wrap items-end gap-4" submit="Save" >
              <input type="hidden" name="job_key" value={s.job_key} />
              <label><span className="label">Every (minutes)</span><input name="interval_minutes" type="number" min={5} defaultValue={s.interval_minutes} className="input !w-32" /></label>
              <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={s.enabled} className="h-4 w-4 accent-[var(--color-accent)]" /> Enabled</label>
            </ActionForm>
          </article>
        ))}
      </div>
      <section aria-labelledby="hist"><h2 id="hist" className="mb-3 font-display text-xl font-semibold">Run history</h2>
        <div className="table-wrap"><table><thead><tr><th>Job</th><th>Trigger</th><th>Status</th><th>Processed</th><th>New</th><th>Updated</th><th>Failed</th><th>Started</th><th>Notes</th></tr></thead><tbody>
          {(history ?? []).map((j: any) => <tr key={j.id}><td>{j.job_key}</td><td className="text-muted">{j.trigger}</td><td className={j.status === "success" ? "text-emerald-400" : j.status === "failed" ? "text-red-400" : "text-amber-400"}>{j.status}</td><td>{j.processed}</td><td>{j.created}</td><td>{j.updated}</td><td>{j.failed}</td><td className="text-muted whitespace-nowrap">{when(j.started_at)}</td><td className="max-w-xs truncate text-xs text-muted" title={JSON.stringify(j.summary?.errors ?? j.summary)}>{(j.summary?.errors?.[0] as string) ?? (j.summary?.fatal as string) ?? (j.summary?.truncated ? "time budget reached; continues next run" : "")}</td></tr>)}
          {!history?.length && <tr><td colSpan={9} className="text-muted">No runs yet.</td></tr>}</tbody></table></div></section>
      <p className="text-xs text-muted">Jobs: {keys.join(", ")}</p>
    </div>
  );
}
