"use client";
import { useActionState } from "react";
import type { ActionResult } from "@/app/admin/actions";

/** Wraps a server action; shows its result message inline. */
export default function ActionForm({ action, children, className = "", submit = "Save", pendingLabel = "Saving…" }: { action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>; children: React.ReactNode; className?: string; submit?: string; pendingLabel?: string }) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} className={className}>
      {children}
      <div className="flex items-center gap-3">
        <button className="btn btn-primary !py-2" disabled={pending}>{pending ? pendingLabel : submit}</button>
        {state && <span role="status" className={`text-sm ${state.ok ? "text-emerald-400" : "text-red-400"}`}>{state.message}</span>}
      </div>
    </form>
  );
}
