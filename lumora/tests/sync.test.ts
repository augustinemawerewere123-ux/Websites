import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb } from "./fake-supabase";

vi.hoisted(() => { process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co"; process.env.SUPABASE_SERVICE_ROLE_KEY = "svc"; });

const db = createFakeDb();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db }));
vi.mock("@/lib/cache", async (orig) => ({ ...(await orig<typeof import("@/lib/cache")>()), cacheDelete: async () => {} }));

const movie = (id: number) => ({ id, title: `Movie ${id}`, overview: "o", poster_path: "/p.jpg", backdrop_path: "/b.jpg", release_date: "2025-01-01", runtime: 100, vote_average: 7.4, vote_count: 10, popularity: 5, original_language: "en", genres: [{ id: 28, name: "Action" }], credits: { cast: [{ id: id * 10, name: "Actor", character: "Hero" }], crew: [{ id: 1, name: "Dir", job: "Director" }] }, videos: { results: [] }, spoken_languages: [], external_ids: { imdb_id: `tt${id}` } });
const show = (id: number) => ({ id, name: `Show ${id}`, overview: "o", poster_path: "/p.jpg", first_air_date: "2024-01-01", vote_average: 8, status: "Returning Series", genres: [{ id: 18, name: "Drama" }], number_of_seasons: 2, seasons: [{ id: 1, season_number: 0, episode_count: 1 }, { id: 2, season_number: 1, episode_count: 2 }, { id: 3, season_number: 2, episode_count: 2 }], credits: { cast: [], crew: [] }, videos: { results: [] }, created_by: [], networks: [] });
const season = (n: number) => ({ episodes: [1, 2].map((e) => ({ id: n * 10 + e, season_number: n, episode_number: e, name: `E${e}`, air_date: "2024-02-02", vote_average: 7 })) });
const list = (ids: number[]) => ({ page: 1, total_pages: 1, total_results: ids.length, results: ids.map((id) => ({ id, title: `T${id}`, name: `T${id}`, vote_average: 7, poster_path: "/p.jpg", backdrop_path: null })) });

let failing = new Set<number>();
function stubFetch() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const u = new URL(String(input));
    const p = u.pathname.replace("/3", "");
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    let m: RegExpMatchArray | null;
    if (p.startsWith("/genre/")) return ok({ genres: [{ id: 28, name: "Action" }, { id: 18, name: "Drama" }] });
    if (/^\/(trending\/movie|movie\/(popular|top_rated|upcoming|now_playing))/.test(p)) return ok(list([603, 604, 666]));
    if (/^\/(trending\/tv|tv\/(popular|top_rated|on_the_air))/.test(p)) return ok(list([1399]));
    if ((m = p.match(/^\/movie\/(\d+)$/))) return failing.has(+m[1]) ? new Response("{}", { status: 404 }) : ok(movie(+m[1]));
    if ((m = p.match(/^\/tv\/(\d+)\/season\/(\d+)$/))) return ok(season(+m[2]));
    if ((m = p.match(/^\/tv\/(\d+)$/))) return ok(show(+m[1]));
    if (p === "/discover/movie" || p === "/discover/tv") return ok(list([777]));
    return new Response("{}", { status: 404 });
  });
}

beforeEach(() => { process.env.TMDB_READ_ACCESS_TOKEN = "t"; failing = new Set(); Object.keys(db.tables).forEach((k) => delete db.tables[k]); db.tables.job_schedules = [{ job_key: "sync_trending", interval_minutes: 360, enabled: true, next_run_at: null }]; });
afterEach(() => vi.restoreAllMocks());

describe("sync_trending job", () => {
  it("imports titles, builds ordered lists, records the run and never duplicates", async () => {
    stubFetch();
    const { runJob } = await import("@/lib/sync/runner");
    const r1 = await runJob("sync_trending", "manual", 20000);
    expect(r1.status).toBe("success");
    expect(db.tables.movies.map((m) => m.id).sort()).toEqual([603, 604, 666]);
    expect(db.tables.tv_shows.map((m) => m.id)).toEqual([1399]);
    expect(db.tables.movie_genres).toHaveLength(3);
    expect(db.tables.genres.map((g) => g.id)).toEqual(expect.arrayContaining([28, 18]));
    expect(db.tables.episodes.length).toBe(4); // season 1 + latest (2) × 2 eps
    expect(db.tables.people.length).toBeGreaterThan(0);
    const trending = db.tables.list_entries.filter((e) => e.list_key === "trending_movies").sort((a, b) => a.rank - b.rank);
    expect(trending.map((e) => e.media_id)).toEqual([603, 604, 666]);
    expect(db.tables.sync_jobs[0]).toMatchObject({ job_key: "sync_trending", status: "success" });
    expect(db.tables.job_schedules[0].next_run_at).toBeTruthy();

    // second run: no duplicates, no new rows
    const r2 = await runJob("sync_trending", "schedule", 20000);
    expect(r2.created).toBe(0);
    expect(db.tables.movies).toHaveLength(3);
    expect(db.tables.credits.filter((c) => c.media_id === 603 && c.kind === "cast")).toHaveLength(1);
  });

  it("isolates a failing title: job is 'partial', error is logged, other titles still import", async () => {
    failing = new Set([666]);
    const spy = stubFetch();
    const { runJob } = await import("@/lib/sync/runner");
    const r = await runJob("sync_trending", "manual", 20000);
    expect(r.status).toBe("partial");
    expect(r.failed).toBeGreaterThan(0);
    expect(db.tables.movies.map((m) => m.id).sort()).toEqual([603, 604]);
    expect(db.tables.system_logs.some((l) => l.level === "error" && /666/.test(JSON.stringify(l.context)))).toBe(true);
    expect(db.tables.list_entries.filter((e) => e.list_key === "popular_movies").map((e) => e.media_id).sort()).toEqual([603, 604]); // failed title not listed
    expect(db.tables.system_logs.filter((l) => /import_movie/.test(l.message))).toHaveLength(1); // logged once, not once per list
    expect(spy).toHaveBeenCalled();
  });

  it("retries transient TMDB failures and then succeeds", async () => {
    const real = stubFetch();
    let hits = 0;
    const impl = real.getMockImplementation()!;
    real.mockImplementation(async (i, o) => { if (String(i).includes("/movie/603") && hits++ < 2) return new Response("{}", { status: 503, headers: { "retry-after": "0" } }); return impl(i, o); });
    const { runJob } = await import("@/lib/sync/runner");
    const r = await runJob("sync_trending", "manual", 30000);
    expect(r.status).toBe("success");
    expect(db.tables.movies.map((m) => m.id)).toContain(603);
    expect(hits).toBeGreaterThanOrEqual(3);
  });

  it("an unknown job fails cleanly", async () => {
    const { runJob } = await import("@/lib/sync/runner");
    expect((await runJob("nope")).status).toBe("failed");
  });
});

describe("dedupe job", () => {
  it("unpublishes duplicates (same IMDb id), keeping the most-voted record", async () => {
    db.tables.movies = [{ id: 1, imdb_id: "tt1", title: "A", release_date: "2020-01-01", vote_count: 5, published: true }, { id: 2, imdb_id: "tt1", title: "A (dup)", release_date: "2020-01-01", vote_count: 50, published: true }, { id: 3, imdb_id: "tt3", title: "B", release_date: "2021-01-01", vote_count: 1, published: true }];
    db.tables.job_schedules.push({ job_key: "dedupe", interval_minutes: 1440, enabled: true });
    const { runJob } = await import("@/lib/sync/runner");
    const r = await runJob("dedupe", "manual", 10000);
    expect(r.status).toBe("success");
    expect(db.tables.movies.find((m) => m.id === 2)!.published).toBe(true);
    expect(db.tables.movies.find((m) => m.id === 1)!.published).toBe(false);
    expect(db.tables.movies.find((m) => m.id === 3)!.published).toBe(true);
  });
});
