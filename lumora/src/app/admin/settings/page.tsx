import ActionForm from "@/components/admin/ActionForm";
import { DEFAULT_LIMITS } from "@/lib/sync/jobs";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveSettings } from "../actions";

export default async function SettingsPage() {
  const { data } = await createAdminClient().from("settings").select("key,value");
  const m = new Map((data ?? []).map((r: any) => [r.key, r.value]));
  const site = (m.get("public.site") ?? {}) as { name?: string; tagline?: string; maintenance?: boolean };
  const lim = { ...DEFAULT_LIMITS, ...((m.get("sync.limits") as object) ?? {}) };
  const lang = (m.get("sync.language") as string) ?? "en-US";
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-display text-3xl font-bold">Website settings</h1>
      <ActionForm action={saveSettings} className="space-y-8" submit="Save settings">
        <fieldset className="grid gap-4 md:grid-cols-2"><legend className="mb-3 font-semibold">Site</legend>
          <label><span className="label">Site name</span><input name="name" defaultValue={site.name ?? "Lumora"} className="input" required /></label>
          <label><span className="label">Tagline</span><input name="tagline" defaultValue={site.tagline ?? ""} className="input" /></label>
          <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" name="maintenance" defaultChecked={site.maintenance} className="accent-[var(--color-accent)]" /> Maintenance mode — visitors see a “be right back” page; admins and the login page still work</label></fieldset>
        <fieldset className="grid gap-4 md:grid-cols-2"><legend className="mb-3 font-semibold">Metadata sync</legend>
          <label><span className="label">Metadata language (TMDB)</span><input name="language" defaultValue={lang} pattern="[a-z]{2}-[A-Z]{2}" className="input" /></label>
          <label><span className="label">Pages per list (20 titles each)</span><input name="pagesPerList" type="number" min={1} max={10} defaultValue={lim.pagesPerList} className="input" /></label>
          <label><span className="label">Discovery pages</span><input name="discoverPages" type="number" min={1} max={10} defaultValue={lim.discoverPages} className="input" /></label>
          <label><span className="label">Refresh batch size</span><input name="refreshBatch" type="number" min={4} max={200} defaultValue={lim.refreshBatch} className="input" /></label>
          <label><span className="label">Episode sync batch</span><input name="episodeBatch" type="number" min={1} max={100} defaultValue={lim.episodeBatch} className="input" /></label>
          <label><span className="label">Time budget per job (ms, ≤ 55000)</span><input name="timeBudgetMs" type="number" min={10000} max={55000} defaultValue={lim.timeBudgetMs} className="input" /></label></fieldset>
      </ActionForm>
    </div>
  );
}
