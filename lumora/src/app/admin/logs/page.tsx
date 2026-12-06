import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";

const COLORS: Record<string, string> = { error: "text-red-400", warn: "text-amber-400", info: "text-sky-400", debug: "text-muted" };

export default async function LogsPage({ searchParams }: { searchParams: Promise<{ level?: string; page?: string }> }) {
  const sp = await searchParams;
  const level = ["error", "warn", "info"].includes(sp.level ?? "") ? sp.level! : "";
  const page = Math.max(1, Number(sp.page) || 1);
  let q = createAdminClient().from("system_logs").select("*", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * 50, page * 50 - 1);
  if (level) q = q.eq("level", level);
  const { data, count } = await q;
  const href = (l: string, p = 1) => `/admin/logs?${new URLSearchParams({ ...(l ? { level: l } : {}), page: String(p) })}`;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-bold">System logs</h1>
      <nav className="flex gap-2" aria-label="Level">{[["", "All"], ["error", "Errors"], ["warn", "Warnings"], ["info", "Info"]].map(([v, l]) => <Link key={v} href={href(v)} className={`rounded-full border px-4 py-1.5 text-sm ${level === v ? "border-accent bg-accent/15" : "border-line"}`}>{l}</Link>)}</nav>
      <div className="table-wrap"><table><thead><tr><th>Time</th><th>Level</th><th>Source</th><th>Message</th></tr></thead><tbody>
        {(data ?? []).map((l: any) => <tr key={l.id}><td className="whitespace-nowrap text-xs text-muted">{new Date(l.created_at).toLocaleString("en-GB")}</td><td className={COLORS[l.level]}>{l.level}</td><td className="whitespace-nowrap">{l.source}</td>
          <td><div>{l.message}</div>{l.context && <details className="text-xs text-muted"><summary className="cursor-pointer">context</summary><pre className="mt-1 max-w-xl overflow-x-auto whitespace-pre-wrap">{JSON.stringify(l.context, null, 2)}</pre></details>}</td></tr>)}
        {!data?.length && <tr><td colSpan={4} className="text-muted">No log entries.</td></tr>}
      </tbody></table></div>
      <div className="flex items-center gap-3">{page > 1 && <Link className="btn btn-ghost" href={href(level, page - 1)}>← Newer</Link>}<span className="text-sm text-muted">Page {page} · {(count ?? 0).toLocaleString()} entries</span>{(count ?? 0) > page * 50 && <Link className="btn btn-ghost" href={href(level, page + 1)}>Older →</Link>}</div>
    </div>
  );
}
