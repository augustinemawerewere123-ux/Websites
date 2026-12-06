import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { hasServiceRole, hasTmdb } from "@/lib/env";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const NAV = [["/admin", "Overview"], ["/admin/sync", "Sync & schedules"], ["/admin/movies", "Movies"], ["/admin/tv", "TV shows"], ["/admin/providers", "Playback"], ["/admin/reports", "Broken links"], ["/admin/users", "Users"], ["/admin/logs", "System logs"], ["/admin/settings", "Settings"]];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin(); // verified server-side on every request
  const ready = hasServiceRole() && hasTmdb();
  return (
    <div className="mx-auto flex max-w-[1500px] flex-col gap-6 px-4 pt-20 pb-10 sm:px-8 lg:flex-row">
      <aside className="lg:sticky lg:top-20 lg:w-56 lg:shrink-0 lg:self-start">
        <p className="mb-2 px-3 text-xs uppercase tracking-widest text-muted">Admin</p>
        <nav className="flex gap-1 overflow-x-auto no-scrollbar lg:flex-col" aria-label="Admin">
          {NAV.map(([href, label]) => <Link key={href} href={href} className="whitespace-nowrap rounded-lg px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white">{label}</Link>)}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        {!ready && <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">Set <code>SUPABASE_SERVICE_ROLE_KEY</code> and <code>TMDB_READ_ACCESS_TOKEN</code> to enable syncing and management actions.</div>}
        {children}
      </div>
    </div>
  );
}
