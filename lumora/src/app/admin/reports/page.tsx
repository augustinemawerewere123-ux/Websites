import Link from "next/link";
import RunJobButton from "@/components/admin/RunJobButton";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveReport } from "../actions";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const status = (await searchParams).status === "closed" ? "closed" : "open";
  const db = createAdminClient();
  let q = db.from("reports").select("*, video_sources(id,label,url,status)").order("created_at", { ascending: false }).limit(100);
  q = status === "open" ? q.eq("status", "open") : q.neq("status", "open");
  const [{ data: reports }, { data: broken }] = await Promise.all([q, db.from("video_sources").select("id,label,url,last_error,media_type,media_id").eq("status", "broken").limit(50)]);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-3xl font-bold">Broken links &amp; reports</h1><RunJobButton job="check_links" label="Check all links now" /></div>
      <nav className="flex gap-2" aria-label="Filter"><Link href="/admin/reports" className={`rounded-full border px-4 py-1.5 text-sm ${status === "open" ? "border-accent bg-accent/15" : "border-line"}`}>Open</Link><Link href="/admin/reports?status=closed" className={`rounded-full border px-4 py-1.5 text-sm ${status === "closed" ? "border-accent bg-accent/15" : "border-line"}`}>Closed</Link></nav>
      <div className="table-wrap"><table><thead><tr><th>Reported</th><th>Title</th><th>Reason</th><th>Source</th><th>Message</th><th>Actions</th></tr></thead><tbody>
        {(reports ?? []).map((r: any) => <tr key={r.id}>
          <td className="whitespace-nowrap text-xs text-muted">{new Date(r.created_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}</td>
          <td>{r.media_type ? <Link className="hover:text-accent-2" href={`/${r.media_type}/${r.media_id}`}>{r.media_type} #{r.media_id}</Link> : "—"}</td><td>{r.reason}</td>
          <td className="max-w-[14rem] truncate text-xs text-muted" title={r.video_sources?.url}>{r.video_sources?.label ?? "—"}</td><td className="max-w-[16rem] truncate text-xs text-muted" title={r.message ?? ""}>{r.message}</td>
          <td>{r.status === "open" ? <form action={resolveReport} className="flex flex-wrap gap-1"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="source_id" value={r.source_id ?? ""} />
            {r.source_id && <button name="intent" value="disable" className="btn btn-ghost !px-3 !py-1 text-xs">Disable source &amp; resolve</button>}
            <button name="intent" value="resolve" className="btn btn-ghost !px-3 !py-1 text-xs">Resolve</button><button name="intent" value="dismiss" className="btn btn-ghost !px-3 !py-1 text-xs">Dismiss</button></form> : <span className="text-xs text-muted">{r.status}</span>}</td></tr>)}
        {!reports?.length && <tr><td colSpan={6} className="text-muted">No {status} reports 🎉</td></tr>}
      </tbody></table></div>
      {!!broken?.length && <section aria-labelledby="bk"><h2 id="bk" className="mb-3 font-display text-xl font-semibold">Sources flagged broken by the link checker</h2>
        <div className="table-wrap"><table><thead><tr><th>Title</th><th>Source</th><th>Error</th></tr></thead><tbody>{broken.map((b: any) => <tr key={b.id}><td>{b.media_type} #{b.media_id}</td><td className="max-w-[20rem] truncate text-xs" title={b.url}>{b.label ?? b.url}</td><td className="text-xs text-red-300">{b.last_error}</td></tr>)}</tbody></table></div>
        <p className="mt-2 text-xs text-muted">Fix or reset these in <Link href="/admin/providers" className="underline">Playback</Link>.</p></section>}
    </div>
  );
}
