import ActionForm from "@/components/admin/ActionForm";
import { createAdminClient } from "@/lib/supabase/admin";
import { addSource, deleteProvider, saveProvider, toggleProvider, updateSource } from "../actions";

export default async function ProvidersPage() {
  const db = createAdminClient();
  const [{ data: providers }, { data: sources }] = await Promise.all([
    db.from("providers").select("*").order("priority"),
    db.from("video_sources").select("*, providers(name)").order("created_at", { ascending: false }).limit(100),
  ]);
  return (
    <div className="space-y-10">
      <div><h1 className="font-display text-3xl font-bold">Playback</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted">Add only sources you own, have licensed, or are explicitly authorised to distribute (your own HLS/MP4 files, a licensed partner&apos;s embed, public-domain or Creative-Commons media). Every source requires a licence note. Do not add pirated streams.</p></div>

      <section aria-labelledby="prov"><h2 id="prov" className="mb-3 font-display text-xl font-semibold">Providers</h2>
        <div className="table-wrap"><table><thead><tr><th>Name</th><th>Kind</th><th>Priority</th><th>URL template</th><th>Licence</th><th>Actions</th></tr></thead><tbody>
          {(providers ?? []).map((p: any) => <tr key={p.id}>
            <td className="font-medium">{p.name}<div className="text-xs text-muted">{p.slug}</div></td><td className="uppercase">{p.kind}</td><td>{p.priority}</td>
            <td className="max-w-[16rem] truncate text-xs text-muted" title={p.url_template ?? ""}>{p.url_template ?? "— (sources added per title)"}</td><td className="max-w-[14rem] truncate text-xs text-muted" title={p.license_note ?? ""}>{p.license_note}</td>
            <td><div className="flex gap-1">
              <form action={toggleProvider}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="enabled" value={String(!p.enabled)} /><button className="btn btn-ghost !px-3 !py-1 text-xs">{p.enabled ? "Disable" : "Enable"}</button></form>
              <form action={deleteProvider}><input type="hidden" name="id" value={p.id} /><button className="btn btn-ghost !px-3 !py-1 text-xs !text-red-300">Delete</button></form></div></td></tr>)}
        </tbody></table></div>
        <details className="mt-4 rounded-2xl border border-line bg-surface/70 p-5"><summary className="cursor-pointer font-medium">＋ Add or edit provider</summary>
          <ActionForm action={saveProvider} className="mt-4 grid gap-4 md:grid-cols-2" submit="Save provider">
            <label><span className="label">Name</span><input name="name" className="input" required /></label>
            <label><span className="label">Slug (unique, a-z0-9-)</span><input name="slug" className="input" required pattern="[a-z0-9-]{2,40}" /></label>
            <label><span className="label">Kind</span><select name="kind" className="input"><option value="embed">Embed (iframe)</option><option value="hls">HLS (.m3u8)</option><option value="file">File (.mp4/.webm)</option></select></label>
            <label><span className="label">Priority (lower = first)</span><input name="priority" type="number" defaultValue={100} className="input" /></label>
            <label className="md:col-span-2"><span className="label">URL template (optional) — variables: {"{tmdb_id} {season} {episode} {anilist_id}"}</span><input name="url_template" className="input" placeholder="https://partner.example/embed/movie/{tmdb_id}" /></label>
            <label className="md:col-span-2"><span className="label">Licence / authorisation note (required)</span><input name="license_note" className="input" required placeholder="e.g. Licensed content partner agreement #123" /></label>
            <fieldset className="md:col-span-2 flex gap-4 text-sm">{["movie", "tv", "anime"].map((t) => <label key={t} className="flex items-center gap-2"><input type="checkbox" name="media_types" value={t} defaultChecked className="accent-[var(--color-accent)]" />{t}</label>)}</fieldset>
          </ActionForm></details></section>

      <section aria-labelledby="src"><h2 id="src" className="mb-3 font-display text-xl font-semibold">Video sources</h2>
        <details className="mb-4 rounded-2xl border border-line bg-surface/70 p-5"><summary className="cursor-pointer font-medium">＋ Attach a source to a title</summary>
          <ActionForm action={addSource} className="mt-4 grid gap-4 md:grid-cols-3" submit="Add source">
            <label><span className="label">Type</span><select name="media_type" className="input"><option value="movie">Movie</option><option value="tv">TV episode</option><option value="anime">Anime episode</option></select></label>
            <label><span className="label">TMDB / AniList id</span><input name="media_id" type="number" min={1} className="input" required /></label>
            <div className="grid grid-cols-2 gap-2"><label><span className="label">Season</span><input name="season" type="number" min={0} defaultValue={0} className="input" /></label><label><span className="label">Episode</span><input name="episode" type="number" min={0} defaultValue={0} className="input" /></label></div>
            <label><span className="label">Kind</span><select name="kind" className="input"><option value="hls">HLS (.m3u8)</option><option value="file">MP4/WebM</option><option value="embed">Embed URL</option></select></label>
            <label className="md:col-span-2"><span className="label">URL</span><input name="url" type="url" required className="input" placeholder="https://cdn.example.com/movie/master.m3u8" /></label>
            <label><span className="label">Label</span><input name="label" className="input" placeholder="Main · 1080p" /></label>
            <label><span className="label">Quality</span><input name="quality" className="input" placeholder="1080p" /></label>
            <label><span className="label">Provider</span><select name="provider_id" className="input"><option value="">— none —</option>{(providers ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="md:col-span-3"><span className="label">Licence / authorisation note (required)</span><input name="license_note" required className="input" placeholder="e.g. Own production — all rights held" /></label>
            <label className="md:col-span-2"><span className="label">Subtitle URL (WebVTT, optional; must allow CORS)</span><input name="subtitle_url" type="url" className="input" /></label>
            <div className="grid grid-cols-2 gap-2"><label><span className="label">Lang</span><input name="subtitle_lang" defaultValue="en" className="input" /></label><label><span className="label">Label</span><input name="subtitle_label" defaultValue="English" className="input" /></label></div>
          </ActionForm></details>
        <div className="table-wrap"><table><thead><tr><th>Title ref</th><th>Source</th><th>Kind</th><th>Status</th><th>Checked</th><th>Actions</th></tr></thead><tbody>
          {(sources ?? []).map((s: any) => <tr key={s.id}>
            <td>{s.media_type} #{s.media_id}{s.media_type !== "movie" && ` S${s.season}E${s.episode}`}</td>
            <td className="max-w-[18rem]"><div className="truncate font-medium">{s.label ?? s.providers?.name ?? "Source"}</div><div className="truncate text-xs text-muted" title={s.url}>{s.url}</div></td><td className="uppercase">{s.kind}</td>
            <td><span className={s.status === "ok" ? "text-emerald-400" : s.status === "broken" ? "text-red-400" : "text-muted"}>{s.active ? s.status : "disabled"}</span>{s.last_error && <div className="max-w-[12rem] truncate text-xs text-red-300" title={s.last_error}>{s.last_error}</div>}</td>
            <td className="whitespace-nowrap text-xs text-muted">{s.last_checked_at ? new Date(s.last_checked_at).toLocaleDateString("en-GB") : "never"}</td>
            <td><form action={updateSource} className="flex gap-1"><input type="hidden" name="id" value={s.id} />
              <button name="action" value={s.active ? "disable" : "enable"} className="btn btn-ghost !px-3 !py-1 text-xs">{s.active ? "Disable" : "Enable"}</button>
              <button name="action" value="reset" className="btn btn-ghost !px-3 !py-1 text-xs">Reset</button>
              <button name="action" value="delete" className="btn btn-ghost !px-3 !py-1 text-xs !text-red-300">Delete</button></form></td></tr>)}
          {!sources?.length && <tr><td colSpan={6} className="text-muted">No sources yet.</td></tr>}
        </tbody></table></div></section>
    </div>
  );
}
