import Link from "next/link";
import RunJobButton from "@/components/admin/RunJobButton";
import { checkApis, getPopular, getStats } from "@/lib/admin";
import { hasServiceRole } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { JOBS } from "@/lib/sync/jobs";

const Stat = ({ label, value, href, warn }: { label: string; value: number | string; href?: string; warn?: boolean }) => {
  const body = <div className={`rounded-2xl border bg-surface/70 p-5 transition hover:bg-surface ${warn ? "border-amber-500/40" : "border-line"}`}><p className="text-sm text-muted">{label}</p><p className="mt-1 font-display text-3xl font-bold tabular-nums">{typeof value === "number" ? value.toLocaleString() : value}</p></div>;
  return href ? <Link href={href}>{body}</Link> : body;
};

export default async function Overview() {
  if (!hasServiceRole()) return <p className="text-muted">Configure the Supabase service role key to see statistics.</p>;
  const db = createAdminClient();
  const [stats, apis, popular, jobs, errors] = await Promise.all([
    getStats(), checkApis(), getPopular(),
    db.from("sync_jobs").select("*").order("started_at", { ascending: false }).limit(6),
    db.from("system_logs").select("*").eq("level", "error").order("created_at", { ascending: false }).limit(5),
  ]);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold">Overview</h1>
        <RunJobButton all jobs={["sync_trending", "sync_anime", "discover_new"]} label="⟳ Manual sync" />
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        <Stat label="Movies" value={stats.movies} href="/admin/movies" /><Stat label="TV shows" value={stats.tv} href="/admin/tv" /><Stat label="Anime" value={stats.anime} />
        <Stat label="Registered users" value={stats.users} href="/admin/users" /><Stat label="Playback sources" value={stats.sources} href="/admin/providers" />
        <Stat label="Broken sources" value={stats.brokenSources} href="/admin/reports" warn={stats.brokenSources > 0} /><Stat label="Open reports" value={stats.openReports} href="/admin/reports" warn={stats.openReports > 0} /><Stat label="Watch sessions" value={stats.views} />
      </div>

      <section aria-labelledby="api"><h2 id="api" className="mb-3 font-display text-xl font-semibold">API connections</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {apis.map((a) => (
            <div key={a.name} className="rounded-2xl border border-line bg-surface/70 p-4">
              <div className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${a.ok ? "bg-emerald-400" : "bg-red-500"}`} aria-hidden /><p className="text-sm font-medium">{a.name}</p></div>
              <p className="mt-2 text-xs text-muted">{a.ok ? `${a.detail}${a.ms ? ` · ${a.ms} ms` : ""}` : a.detail}</p>
            </div>
          ))}
        </div></section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section aria-labelledby="pop"><h2 id="pop" className="mb-3 font-display text-xl font-semibold">Most popular titles</h2>
          <div className="table-wrap"><table><tbody>{popular.map((p, i) => <tr key={`${p.type}${p.id}`}><td className="w-8 text-muted">{i + 1}</td><td><Link className="hover:text-accent-2" href={`/${p.type}/${p.id}`}>{p.title}</Link></td><td className="text-right text-muted">{p.metric}</td></tr>)}{!popular.length && <tr><td className="text-muted">No data yet</td></tr>}</tbody></table></div></section>
        <section aria-labelledby="sync"><h2 id="sync" className="mb-3 font-display text-xl font-semibold">Synchronisation status</h2>
          <div className="table-wrap"><table><thead><tr><th>Job</th><th>Status</th><th>+new / ~upd / ✗fail</th><th>When</th></tr></thead><tbody>
            {(jobs.data ?? []).map((j: any) => <tr key={j.id}><td>{j.job_key}</td><td><span className={j.status === "success" ? "text-emerald-400" : j.status === "failed" ? "text-red-400" : j.status === "running" ? "text-sky-400" : "text-amber-400"}>{j.status}</span></td><td className="tabular-nums">{j.created} / {j.updated} / {j.failed}</td><td className="text-muted">{new Date(j.started_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}</td></tr>)}
            {!jobs.data?.length && <tr><td colSpan={4} className="text-muted">No jobs yet — press “Manual sync”.</td></tr>}</tbody></table></div>
          <p className="mt-2 text-xs text-muted">{Object.keys(JOBS).length} automated jobs · <Link href="/admin/sync" className="underline">manage schedules</Link></p></section>
      </div>
      {!!errors.data?.length && <section aria-labelledby="err"><h2 id="err" className="mb-3 font-display text-xl font-semibold">Recent errors</h2>
        <ul className="space-y-2">{errors.data.map((e: any) => <li key={e.id} className="rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm"><span className="text-red-300">{e.source}</span> — {e.message}<span className="ml-2 text-xs text-muted">{new Date(e.created_at).toLocaleString("en-GB")}</span></li>)}</ul></section>}
    </div>
  );
}
