"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { cacheDelete } from "@/lib/cache";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import { importMovie, importTv } from "@/lib/sync/importers";
import { isSafePublicUrl } from "@/lib/sync/util";
import { providerBody, sourceBody } from "@/lib/validators";

const db = () => createAdminClient();
export type ActionResult = { ok: boolean; message: string };
const ok = (message: string): ActionResult => ({ ok: true, message });
const bad = (message: string): ActionResult => ({ ok: false, message });
const bust = async (...paths: string[]) => { await cacheDelete("home:"); await cacheDelete("movie:"); await cacheDelete("tv:"); paths.forEach((p) => revalidatePath(p)); };

// ── schedules & settings ──
export async function saveSchedule(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = z.object({ job_key: z.string(), interval_minutes: z.coerce.number().int().min(5).max(43200) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return bad("Interval must be between 5 minutes and 30 days.");
  const { error } = await db().from("job_schedules").update({ interval_minutes: p.data.interval_minutes, enabled: fd.get("enabled") === "on", next_run_at: new Date(Date.now() + p.data.interval_minutes * 60000).toISOString() }).eq("job_key", p.data.job_key);
  if (error) return bad(error.message);
  await logger.info("admin", `Schedule ${p.data.job_key} updated`, { by: admin.id });
  revalidatePath("/admin/sync");
  return ok("Schedule saved");
}

export async function saveSettings(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const p = z.object({
    name: z.string().min(1).max(40), tagline: z.string().max(120), language: z.string().regex(/^[a-z]{2}-[A-Z]{2}$/),
    pagesPerList: z.coerce.number().int().min(1).max(10), discoverPages: z.coerce.number().int().min(1).max(10),
    refreshBatch: z.coerce.number().int().min(4).max(200), episodeBatch: z.coerce.number().int().min(1).max(100), timeBudgetMs: z.coerce.number().int().min(10000).max(55000),
  }).safeParse(Object.fromEntries(fd));
  if (!p.success) return bad(p.error.issues[0]?.message ?? "Invalid settings");
  const { name, tagline, language, ...limits } = p.data;
  const rows = [
    { key: "public.site", value: { name, tagline, maintenance: fd.get("maintenance") === "on" } },
    { key: "sync.language", value: language }, { key: "sync.limits", value: limits },
  ].map((r) => ({ ...r, updated_at: new Date().toISOString() }));
  const { error } = await db().from("settings").upsert(rows);
  if (error) return bad(error.message);
  revalidatePath("/admin/settings");
  return ok("Settings saved");
}

// ── titles ──
export async function importByTmdbId(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const p = z.object({ kind: z.enum(["movie", "tv"]), id: z.coerce.number().int().positive() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return bad("Enter a valid TMDB id.");
  try {
    const r = p.data.kind === "movie" ? await importMovie(db(), p.data.id) : await importTv(db(), p.data.id, { seasons: "latest" });
    await bust("/admin/movies", "/admin/tv");
    return ok(`${r.created ? "Imported" : "Refreshed"} “${"title" in r ? r.title : r.name}”`);
  } catch (e: any) { return bad(`TMDB import failed: ${e.message}`); }
}

export async function setPublished(fd: FormData) {
  await requireAdmin();
  const p = z.object({ table: z.enum(["movies", "tv_shows", "anime"]), id: z.coerce.number(), published: z.enum(["true", "false"]) }).parse(Object.fromEntries(fd));
  await db().from(p.table).update({ published: p.published === "true" }).eq("id", p.id);
  await bust("/admin/movies", "/admin/tv");
}

export async function deleteTitle(fd: FormData) {
  await requireAdmin();
  const p = z.object({ table: z.enum(["movies", "tv_shows", "anime"]), id: z.coerce.number() }).parse(Object.fromEntries(fd));
  await db().from(p.table).delete().eq("id", p.id);
  await bust("/admin/movies", "/admin/tv");
}

export async function refreshTitle(fd: FormData) {
  await requireAdmin();
  const p = z.object({ kind: z.enum(["movie", "tv"]), id: z.coerce.number() }).parse(Object.fromEntries(fd));
  if (p.kind === "movie") await importMovie(db(), p.id); else await importTv(db(), p.id, { seasons: "latest" });
  await bust("/admin/movies", "/admin/tv");
}

// ── users ──
export async function setAdminRole(fd: FormData) {
  const me = await requireAdmin();
  const p = z.object({ user_id: z.string().uuid(), make: z.enum(["true", "false"]) }).parse(Object.fromEntries(fd));
  if (p.user_id === me.id && p.make === "false") return; // never lock yourself out
  if (p.make === "true") await db().from("admin_users").upsert({ user_id: p.user_id, granted_by: me.id });
  else await db().from("admin_users").delete().eq("user_id", p.user_id);
  await logger.warn("admin", `Admin role ${p.make === "true" ? "granted to" : "revoked from"} ${p.user_id}`, { by: me.id });
  revalidatePath("/admin/users");
}

export async function deleteUser(fd: FormData) {
  const me = await requireAdmin();
  const id = z.string().uuid().parse(fd.get("user_id"));
  if (id === me.id) return;
  await db().auth.admin.deleteUser(id);
  await logger.warn("admin", `User ${id} deleted`, { by: me.id });
  revalidatePath("/admin/users");
}

// ── providers & sources ──
export async function saveProvider(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const p = providerBody.safeParse(Object.fromEntries(fd));
  if (!p.success) return bad(p.error.issues[0]?.message ?? "Invalid provider");
  const tpl = p.data.url_template?.trim() || null;
  if (tpl && !tpl.startsWith("https://")) return bad("URL template must start with https://");
  const { error } = await db().from("providers").upsert({ ...p.data, url_template: tpl, media_types: fd.getAll("media_types").length ? fd.getAll("media_types").map(String) : ["movie", "tv", "anime"] }, { onConflict: "slug" });
  if (error) return bad(error.message);
  revalidatePath("/admin/providers");
  return ok("Provider saved");
}

export async function toggleProvider(fd: FormData) {
  await requireAdmin();
  const p = z.object({ id: z.string().uuid(), enabled: z.enum(["true", "false"]) }).parse(Object.fromEntries(fd));
  await db().from("providers").update({ enabled: p.enabled === "true" }).eq("id", p.id);
  revalidatePath("/admin/providers");
}

export async function deleteProvider(fd: FormData) {
  await requireAdmin();
  await db().from("providers").delete().eq("id", z.string().uuid().parse(fd.get("id")));
  revalidatePath("/admin/providers");
}

export async function addSource(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireAdmin();
  const p = sourceBody.safeParse(Object.fromEntries(fd));
  if (!p.success) return bad(p.error.issues[0]?.message ?? "Invalid source");
  if (!isSafePublicUrl(p.data.url)) return bad("URL must be a public http(s) address.");
  const { provider_id, ...rest } = p.data;
  const { data, error } = await db().from("video_sources").insert({ ...rest, provider_id: provider_id || null }).select("id").single();
  if (error) return bad(error.message);
  const vtt = String(fd.get("subtitle_url") ?? "").trim();
  if (vtt && data) {
    if (!isSafePublicUrl(vtt)) return bad("Source saved, but subtitle URL is not valid.");
    await db().from("subtitles").insert({ source_id: data.id, language: String(fd.get("subtitle_lang") || "en").slice(0, 8), label: String(fd.get("subtitle_label") || "English").slice(0, 40), url: vtt, is_default: false });
  }
  revalidatePath("/admin/providers");
  return ok("Source added");
}

export async function updateSource(fd: FormData) {
  await requireAdmin();
  const p = z.object({ id: z.string().uuid(), action: z.enum(["enable", "disable", "delete", "reset"]) }).parse(Object.fromEntries(fd));
  if (p.action === "delete") await db().from("video_sources").delete().eq("id", p.id);
  else if (p.action === "reset") await db().from("video_sources").update({ status: "unknown", last_error: null, active: true }).eq("id", p.id);
  else await db().from("video_sources").update({ active: p.action === "enable" }).eq("id", p.id);
  revalidatePath("/admin/providers"); revalidatePath("/admin/reports");
}

// ── reports ──
export async function resolveReport(fd: FormData) {
  const me = await requireAdmin();
  const p = z.object({ id: z.string().uuid(), intent: z.enum(["resolve", "dismiss", "disable"]), source_id: z.string().optional() }).parse(Object.fromEntries(fd));
  const status = p.intent === "dismiss" ? "dismissed" : "resolved";
  await db().from("reports").update({ status }).eq("id", p.id);
  if (p.intent === "disable" && p.source_id) await db().from("video_sources").update({ active: false, status: "broken" }).eq("id", p.source_id);
  await logger.info("admin", `Report ${p.id} ${status}`, { by: me.id });
  revalidatePath("/admin/reports");
}
