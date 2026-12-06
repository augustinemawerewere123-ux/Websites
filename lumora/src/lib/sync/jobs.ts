import type { SupabaseClient } from "@supabase/supabase-js";
import { animePage, type AnimeSort } from "@/lib/anilist";
import { cacheDelete } from "@/lib/cache";
import { fetchWithRetry } from "@/lib/http";
import { logger } from "@/lib/logger";
import { discoverMovies, discoverTv, genreList, MOVIE_LISTS, TV_LISTS, type TmdbListItem } from "@/lib/tmdb";
import { importAnime, importMovie, importSeason, importTv } from "./importers";
import { chunk, isSafePublicUrl, pmap } from "./util";

export interface Limits { pagesPerList: number; discoverPages: number; refreshBatch: number; episodeBatch: number; timeBudgetMs: number }
export const DEFAULT_LIMITS: Limits = { pagesPerList: 3, discoverPages: 3, refreshBatch: 40, episodeBatch: 15, timeBudgetMs: 50000 };

export interface JobCtx {
  db: SupabaseClient;
  limits: Limits;
  lang: string;
  deadline: number;
  counters: { processed: number; created: number; updated: number; failed: number };
  summary: Record<string, unknown>;
  truncated: boolean;
  timeLeft(): number;
  fail(source: string, err: unknown, context?: Record<string, unknown>): Promise<void>;
}

export type JobFn = (ctx: JobCtx) => Promise<void>;
const CONCURRENCY = 4;
const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

// ───────────── shared helpers ─────────────
async function existingIds(db: SupabaseClient, table: "movies" | "tv_shows", ids: number[]): Promise<Set<number>> {
  const found = new Set<number>();
  for (const part of chunk(ids, 200)) {
    const { data, error } = await db.from(table).select("id").in("id", part);
    if (error) throw error;
    data?.forEach((r: any) => found.add(r.id));
  }
  return found;
}

const failedThisRun = new WeakMap<JobCtx, Set<string>>();

/** Import every id that is not yet in the DB. A title that fails is not retried again within the same run. */
async function importMissing(ctx: JobCtx, kind: "movie" | "tv", ids: number[]) {
  const table = kind === "movie" ? "movies" : "tv_shows";
  const have = await existingIds(ctx.db, table, ids);
  const bad = failedThisRun.get(ctx) ?? failedThisRun.set(ctx, new Set()).get(ctx)!;
  const missing = ids.filter((id) => !have.has(id) && !bad.has(`${kind}:${id}`));
  const results = await pmap(missing, CONCURRENCY, async (id) => {
    if (ctx.timeLeft() < 3000) { ctx.truncated = true; return; }
    const r = kind === "movie" ? await importMovie(ctx.db, id, ctx.lang) : await importTv(ctx.db, id, { lang: ctx.lang, seasons: "latest" });
    ctx.counters.processed++;
    if (r.created) ctx.counters.created++;
  });
  results.forEach((r, i) => {
    if (r.status === "rejected") { bad.add(`${kind}:${missing[i]}`); ctx.counters.failed++; void ctx.fail(`import_${kind}`, r.reason, { tmdb_id: missing[i] }); }
  });
}

async function writeList(ctx: JobCtx, key: string, type: "movie" | "tv" | "anime", ids: number[]) {
  if (!ids.length) return;
  const started = new Date().toISOString();
  const seen = new Set<number>();
  const rows = ids.filter((id) => !seen.has(id) && seen.add(id)).map((id, i) => ({ list_key: key, media_type: type, media_id: id, rank: i + 1, refreshed_at: new Date().toISOString() }));
  const { error } = await ctx.db.from("list_entries").upsert(rows, { onConflict: "list_key,media_type,media_id" });
  if (error) throw error;
  await ctx.db.from("list_entries").delete().eq("list_key", key).lt("refreshed_at", started);
}

async function collect(fetchPage: (p: number) => Promise<{ results: TmdbListItem[]; total_pages: number }>, pages: number): Promise<number[]> {
  const ids: number[] = [];
  for (let p = 1; p <= pages; p++) {
    const r = await fetchPage(p);
    ids.push(...r.results.map((x) => x.id));
    if (p >= r.total_pages) break;
  }
  return ids;
}

// ───────────── jobs ─────────────
export const sync_trending: JobFn = async (ctx) => {
  try {
    const g = await genreList();
    await ctx.db.from("genres").upsert(g.map((x) => ({ id: x.id, name: x.name, slug: x.name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") })), { onConflict: "id" });
  } catch (e) { await ctx.fail("genres", e); }

  const lists = [
    ...Object.entries(MOVIE_LISTS).map(([k, f]) => ({ k, kind: "movie" as const, f })),
    ...Object.entries(TV_LISTS).map(([k, f]) => ({ k, kind: "tv" as const, f })),
  ];
  for (const l of lists) {
    if (ctx.timeLeft() < 5000) { ctx.truncated = true; break; }
    try {
      const ids = await collect(l.f as any, ctx.limits.pagesPerList);
      await importMissing(ctx, l.kind, ids);
      const have = await existingIds(ctx.db, l.kind === "movie" ? "movies" : "tv_shows", ids);
      await writeList(ctx, l.k, l.kind, ids.filter((i) => have.has(i)));
      ctx.summary[l.k] = ids.length;
    } catch (e) { ctx.counters.failed++; await ctx.fail(`list_${l.k}`, e); }
  }
  await cacheDelete("home:");
};

export const discover_new: JobFn = async (ctx) => {
  const common = { sort_by: "popularity.desc", include_adult: false, "vote_count.gte": 0 };
  try {
    const movies = await collect((p) => discoverMovies({ ...common, page: p, "primary_release_date.gte": daysAgo(45), "primary_release_date.lte": daysAgo(-60) }), ctx.limits.discoverPages);
    await importMissing(ctx, "movie", movies);
    ctx.summary.movies_seen = movies.length;
  } catch (e) { ctx.counters.failed++; await ctx.fail("discover_movies", e); }
  try {
    const tv = await collect((p) => discoverTv({ ...common, page: p, "first_air_date.gte": daysAgo(90), "first_air_date.lte": daysAgo(-30) }), ctx.limits.discoverPages);
    await importMissing(ctx, "tv", tv);
    ctx.summary.tv_seen = tv.length;
  } catch (e) { ctx.counters.failed++; await ctx.fail("discover_tv", e); }
  // Long-tail: well-rated catalogue titles so the library keeps growing beyond whatever is trending
  try {
    const classics = await collect((p) => discoverMovies({ ...common, page: p + Math.floor(Math.random() * 20), "vote_count.gte": 1500, sort_by: "vote_average.desc" }), 1);
    await importMissing(ctx, "movie", classics);
  } catch (e) { await ctx.fail("discover_catalogue", e); }
  await cacheDelete("home:");
};

export const refresh_metadata: JobFn = async (ctx) => {
  const half = Math.ceil(ctx.limits.refreshBatch / 2);
  const [{ data: movies }, { data: shows }] = await Promise.all([
    ctx.db.from("movies").select("id").order("synced_at", { ascending: true }).limit(half),
    ctx.db.from("tv_shows").select("id").order("synced_at", { ascending: true }).limit(half),
  ]);
  const work = [...(movies ?? []).map((r: any) => ({ k: "movie" as const, id: r.id as number })), ...(shows ?? []).map((r: any) => ({ k: "tv" as const, id: r.id as number }))];
  const res = await pmap(work, CONCURRENCY, async (w) => {
    if (ctx.timeLeft() < 3000) { ctx.truncated = true; return; }
    if (w.k === "movie") await importMovie(ctx.db, w.id, ctx.lang);
    else await importTv(ctx.db, w.id, { lang: ctx.lang, seasons: "latest" });
    ctx.counters.processed++;
    ctx.counters.updated++;
  });
  res.forEach((r, i) => { if (r.status === "rejected") { ctx.counters.failed++; void ctx.fail("refresh", r.reason, work[i]); } });
};

export const update_ratings: JobFn = async (ctx) => {
  // Most visible titles = those in curated lists; refresh vote/popularity via details
  const { data: entries } = await ctx.db.from("list_entries").select("media_type,media_id").in("media_type", ["movie", "tv"]).lte("rank", 20);
  const uniq = [...new Map((entries ?? []).map((e: any) => [`${e.media_type}:${e.media_id}`, e])).values()].slice(0, ctx.limits.refreshBatch * 2);
  const { tmdb } = await import("@/lib/tmdb");
  const res = await pmap(uniq, CONCURRENCY, async (e: any) => {
    if (ctx.timeLeft() < 3000) { ctx.truncated = true; return; }
    const d = await tmdb<any>(`/${e.media_type}/${e.media_id}`, {}, ctx.lang);
    const table = e.media_type === "movie" ? "movies" : "tv_shows";
    const { error } = await ctx.db.from(table).update({ vote_average: Math.round(d.vote_average * 10) / 10, vote_count: d.vote_count, popularity: d.popularity }).eq("id", e.media_id);
    if (error) throw error;
    ctx.counters.processed++;
    ctx.counters.updated++;
  });
  res.forEach((r, i) => { if (r.status === "rejected") { ctx.counters.failed++; void ctx.fail("ratings", r.reason, uniq[i] as any); } });
};

export const sync_episodes: JobFn = async (ctx) => {
  const { data: shows, error } = await ctx.db
    .from("tv_shows")
    .select("id,status,number_of_seasons")
    .in("status", ["Returning Series", "In Production", "Planned", "Pilot"])
    .order("synced_at", { ascending: true })
    .limit(ctx.limits.episodeBatch);
  if (error) throw error;
  const res = await pmap(shows ?? [], CONCURRENCY, async (s: any) => {
    if (ctx.timeLeft() < 3000) { ctx.truncated = true; return; }
    const r = await importTv(ctx.db, s.id, { lang: ctx.lang, seasons: "latest" });
    ctx.counters.processed++;
    ctx.counters.updated++;
    ctx.summary.episodes_imported = Number(ctx.summary.episodes_imported ?? 0) + r.episodes;
  });
  res.forEach((r, i) => { if (r.status === "rejected") { ctx.counters.failed++; void ctx.fail("episodes", r.reason, { show_id: (shows as any[])[i].id }); } });
};

export const sync_anime: JobFn = async (ctx) => {
  const sets: { key: string; sort: AnimeSort; status?: "RELEASING" }[] = [
    { key: "anime_trending", sort: "TRENDING_DESC" },
    { key: "anime_popular", sort: "POPULARITY_DESC" },
    { key: "anime_airing", sort: "POPULARITY_DESC", status: "RELEASING" },
    { key: "anime_top", sort: "SCORE_DESC" },
  ];
  for (const s of sets) {
    if (ctx.timeLeft() < 4000) { ctx.truncated = true; break; }
    try {
      const ids: number[] = [];
      for (let p = 1; p <= Math.min(ctx.limits.pagesPerList, 3); p++) {
        const page = await animePage(p, 25, s.sort, s.status);
        for (const m of page.media) {
          if (m.isAdult) continue;
          const created = await importAnime(ctx.db, m);
          ctx.counters.processed++;
          created ? ctx.counters.created++ : ctx.counters.updated++;
          ids.push(m.id);
        }
        if (!page.pageInfo.hasNextPage) break;
      }
      await writeList(ctx, s.key, "anime", ids);
      ctx.summary[s.key] = ids.length;
    } catch (e) { ctx.counters.failed++; await ctx.fail(`anime_${s.key}`, e); }
  }
  await cacheDelete("home:");
};

export const check_links: JobFn = async (ctx) => {
  const { data: sources, error } = await ctx.db.from("video_sources").select("id,kind,url,status").eq("active", true).order("last_checked_at", { ascending: true, nullsFirst: true }).limit(60);
  if (error) throw error;
  let broken = 0;
  await pmap(sources ?? [], 6, async (s: any) => {
    if (ctx.timeLeft() < 2000) { ctx.truncated = true; return; }
    let status: "ok" | "broken" = "ok";
    let err: string | null = null;
    if (!isSafePublicUrl(s.url)) { status = "broken"; err = "URL blocked (non-public address)"; }
    else {
      try {
        const res = await fetchWithRetry(s.url, { method: "GET", headers: { Range: "bytes=0-1023" }, redirect: "follow" }, { retries: 1, timeoutMs: 8000, baseDelayMs: 300 });
        if (s.kind === "hls") {
          const text = await res.text();
          if (!text.includes("#EXTM3U")) { status = "broken"; err = "Not a valid HLS playlist"; }
        }
      } catch (e: any) { status = "broken"; err = String(e?.message ?? e).slice(0, 200); }
    }
    if (status === "broken") broken++;
    await ctx.db.from("video_sources").update({ status, last_error: err, last_checked_at: new Date().toISOString() }).eq("id", s.id);
    ctx.counters.processed++;
    ctx.counters.updated++;
  });
  ctx.summary.broken = broken;
  if (broken) await logger.warn("check_links", `${broken} broken playback source(s) found`);
};

export const dedupe: JobFn = async (ctx) => {
  let unpublished = 0;
  for (const [table, titleCol, dateCol] of [["movies", "title", "release_date"], ["tv_shows", "name", "first_air_date"]] as const) {
    const { data } = await ctx.db.from(table).select(`id,imdb_id,${titleCol},${dateCol},vote_count,published`).eq("published", true).limit(20000);
    const groups = new Map<string, any[]>();
    for (const r of (data ?? []) as any[]) {
      const key = r.imdb_id ? `imdb:${r.imdb_id}` : `t:${String(r[titleCol]).toLowerCase()}|${String(r[dateCol] ?? "").slice(0, 4)}`;
      if (!r[dateCol] && !r.imdb_id) continue; // not enough info to call it a duplicate
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    for (const rows of groups.values()) {
      if (rows.length < 2) continue;
      rows.sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0));
      const extras = rows.slice(1).map((r) => r.id);
      await ctx.db.from(table).update({ published: false }).in("id", extras);
      unpublished += extras.length;
      await logger.info("dedupe", `Unpublished ${extras.length} duplicate(s) in ${table}`, { kept: rows[0].id, extras });
    }
  }
  // orphan list entries
  for (const [type, table] of [["movie", "movies"], ["tv", "tv_shows"], ["anime", "anime"]] as const) {
    const { data: ents } = await ctx.db.from("list_entries").select("media_id").eq("media_type", type);
    const ids = [...new Set((ents ?? []).map((e: any) => e.media_id as number))];
    if (!ids.length) continue;
    const have = new Set<number>();
    for (const part of chunk(ids, 200)) {
      const { data } = await ctx.db.from(table).select("id").in("id", part).eq("published", true);
      data?.forEach((r: any) => have.add(r.id));
    }
    const orphans = ids.filter((i) => !have.has(i));
    if (orphans.length) await ctx.db.from("list_entries").delete().eq("media_type", type).in("media_id", orphans);
  }
  // housekeeping
  await ctx.db.from("system_logs").delete().lt("created_at", new Date(Date.now() - 30 * 864e5).toISOString());
  await ctx.db.from("sync_jobs").delete().lt("started_at", new Date(Date.now() - 60 * 864e5).toISOString());
  await ctx.db.from("rate_limits").delete().lt("reset_at", new Date().toISOString());
  ctx.counters.processed = unpublished;
  ctx.counters.updated = unpublished;
  ctx.summary.duplicates_unpublished = unpublished;
};

export const system_report: JobFn = async (ctx) => {
  const count = async (table: string, f?: (q: any) => any) => {
    let q: any = ctx.db.from(table).select("*", { count: "exact", head: true });
    if (f) q = f(q);
    const { count: c } = await q;
    return c ?? 0;
  };
  const since = new Date(Date.now() - 864e5).toISOString();
  const report = {
    movies: await count("movies"), tv_shows: await count("tv_shows"), anime: await count("anime"),
    users: await count("profiles"),
    open_reports: await count("reports", (q) => q.eq("status", "open")),
    broken_sources: await count("video_sources", (q) => q.eq("status", "broken")),
    failed_jobs_24h: await count("sync_jobs", (q) => q.eq("status", "failed").gte("started_at", since)),
    errors_24h: await count("system_logs", (q) => q.eq("level", "error").gte("created_at", since)),
  };
  ctx.summary = { ...ctx.summary, ...report };
  ctx.counters.processed = 1;
  await logger.info("system_report", "Daily system report", report);
};

export const JOBS: Record<string, JobFn> = { sync_trending, discover_new, refresh_metadata, update_ratings, sync_episodes, sync_anime, check_links, dedupe, system_report };
export { importSeason };
