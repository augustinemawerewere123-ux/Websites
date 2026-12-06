import { cacheGet, cacheSet } from "@/lib/cache";
import { anilist } from "@/lib/anilist";
import { hasRedis, hasServiceRole, hasSupabase, hasTmdb, serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { tmdb } from "@/lib/tmdb";

export interface ApiStatus { name: string; configured: boolean; ok: boolean; ms: number | null; detail: string }

async function time<T>(fn: () => Promise<T>): Promise<{ ok: boolean; ms: number; detail: string }> {
  const t = Date.now();
  try { await fn(); return { ok: true, ms: Date.now() - t, detail: "Connected" }; }
  catch (e: any) { return { ok: false, ms: Date.now() - t, detail: String(e?.message ?? e).slice(0, 120) }; }
}

export async function checkApis(): Promise<ApiStatus[]> {
  const out: ApiStatus[] = [];
  out.push({ name: "Supabase (database & auth)", configured: hasSupabase() && hasServiceRole(), ...(hasServiceRole() ? await time(async () => { const { error } = await createAdminClient().from("settings").select("key").limit(1); if (error) throw error; }) : { ok: false, ms: 0, detail: "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY" }) });
  out.push({ name: "TMDB (movies & TV)", configured: hasTmdb(), ...(hasTmdb() ? await time(() => tmdb("/configuration")) : { ok: false, ms: 0, detail: "Missing TMDB_READ_ACCESS_TOKEN" }) });
  out.push({ name: "AniList (anime)", configured: true, ...(await time(() => anilist(`{ Page(perPage:1){ media(type:ANIME){ id } } }`, {}, { retries: 0, timeoutMs: 6000 }))) });
  const r = serverEnv();
  out.push({ name: "Redis cache (Upstash)", configured: hasRedis(), ...(hasRedis() ? await time(async () => { const res = await fetch(r.redisUrl, { method: "POST", headers: { Authorization: `Bearer ${r.redisToken}` }, body: JSON.stringify(["PING"]) }); if (!res.ok) throw new Error(`HTTP ${res.status}`); }) : { ok: true, ms: 0, detail: "Not configured — using in-memory cache" }) });
  return out;
}

export async function getStats() {
  const db = createAdminClient();
  const count = async (t: string, f?: (q: any) => any) => { let q: any = db.from(t).select("*", { count: "exact", head: true }); if (f) q = f(q); return (await q).count ?? 0; };
  const [movies, tv, anime, users, views, openReports, brokenSources, sources] = await Promise.all([
    count("movies"), count("tv_shows"), count("anime"), count("profiles"), count("watch_history"),
    count("reports", (q) => q.eq("status", "open")), count("video_sources", (q) => q.eq("status", "broken")), count("video_sources"),
  ]);
  return { movies, tv, anime, users, views, openReports, brokenSources, sources };
}

/** Most-watched titles by distinct viewers, falling back to TMDB popularity. */
export async function getPopular() {
  const db = createAdminClient();
  const { data: hist } = await db.from("watch_history").select("media_type,media_id,title,poster").order("updated_at", { ascending: false }).limit(2000);
  const tally = new Map<string, { type: string; id: number; title: string; n: number }>();
  (hist ?? []).forEach((h: any) => { const k = `${h.media_type}:${h.media_id}`; const e = tally.get(k) ?? { type: h.media_type, id: h.media_id, title: h.title, n: 0 }; e.n++; tally.set(k, e); });
  const watched = [...tally.values()].sort((a, b) => b.n - a.n).slice(0, 8).map((x) => ({ ...x, metric: `${x.n} views` }));
  if (watched.length >= 5) return watched;
  const { data } = await db.from("movies").select("id,title,popularity").eq("published", true).order("popularity", { ascending: false }).limit(8);
  return (data ?? []).map((m: any) => ({ type: "movie", id: m.id, title: m.title, n: 0, metric: `popularity ${Math.round(m.popularity)}` }));
}
