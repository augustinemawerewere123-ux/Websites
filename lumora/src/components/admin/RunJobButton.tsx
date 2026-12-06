"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RunJobButton({ job, label = "Run now", all = false, jobs = [] }: { job?: string; label?: string; all?: boolean; jobs?: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const run = async () => {
    setBusy(true); setMsg("");
    try {
      const list = all ? jobs : [job!];
      const out: string[] = [];
      for (const j of list) {
        setMsg(`Running ${j}…`);
        const res = await fetch("/api/admin/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ job: j }) });
        const data = await res.json();
        if (!res.ok) { setMsg(data.error ?? "Failed"); setBusy(false); return; }
        out.push(`${j}: ${data.status} (${data.created} new, ${data.updated} updated, ${data.failed} failed)`);
      }
      setMsg(out.join(" · "));
      router.refresh();
    } catch { setMsg("Request failed (jobs are limited to ~60s per run; run again to continue)"); }
    setBusy(false);
  };
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button onClick={run} disabled={busy} className={`btn ${all ? "btn-primary" : "btn-ghost"} !py-1.5 text-sm`}>{busy ? "Running…" : label}</button>
      {msg && <span role="status" className="max-w-md text-xs text-muted">{msg}</span>}
    </span>
  );
}
