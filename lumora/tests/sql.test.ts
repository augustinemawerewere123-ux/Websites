import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

/** Applies the real migrations to an in-process Postgres with a minimal Supabase `auth` stub, then exercises RLS + RPCs. */
let db: PGlite;
const sql = (f: string) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), "utf8");
const U1 = "11111111-1111-1111-1111-111111111111", U2 = "22222222-2222-2222-2222-222222222222", ADMIN = "99999999-9999-9999-9999-999999999999";

async function as(uid: string | null, q: string, params: unknown[] = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${uid ? "authenticated" : "anon"};`);
  try { return await db.query(q, params); } finally { await db.exec("reset role"); }
}

beforeAll(async () => {
  db = new PGlite({ extensions: { pg_trgm, unaccent } });
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  `);
  await db.exec(sql("0001_schema.sql"));
  await db.exec(sql("0002_rls.sql"));
  await db.exec(sql("0003_seed.sql"));
  await db.exec(`grant usage on schema public to anon, authenticated; grant select on all tables in schema public to anon, authenticated;
    grant insert, update, delete on all tables in schema public to authenticated; grant execute on all functions in schema public to anon, authenticated;`);
  await db.exec(`revoke execute on function public.recommend_for_user(uuid, integer) from anon, authenticated;`);
  await db.exec(`insert into auth.users (id, email) values ('${U1}','a@x.test'),('${U2}','b@x.test'),('${ADMIN}','admin@x.test');
    insert into admin_users (user_id) values ('${ADMIN}');`);
  await db.exec(`
    insert into movies (id,title,overview,release_date,vote_average,vote_count,popularity,original_language,poster_path) values
      (603,'The Matrix','A hacker learns the truth','1999-03-30',8.2,25000,90,'en','/m.jpg'),
      (604,'The Matrix Reloaded','Sequel','2003-05-15',7.0,12000,60,'en','/m2.jpg'),
      (27205,'Inception','Dream heist','2010-07-15',8.4,34000,80,'en','/i.jpg'),
      (999,'Hidden Movie','secret','2020-01-01',5,10,1,'en',null);
    update movies set published=false where id=999;
    insert into movie_genres values (603,28),(603,878),(604,28),(604,878),(27205,878),(27205,28);
    insert into tv_shows (id,name,overview,first_air_date,vote_average,popularity,original_language) values (1399,'Game of Thrones','Houses fight','2011-04-17',8.4,70,'en');
    insert into tv_genres values (1399,18);
    insert into anime (id,title_romaji,title_english,average_score,popularity,season_year) values (21,'One Piece','One Piece',88,500000,1999);`);
});

describe("migrations", () => {
  it("apply cleanly and seed", async () => {
    expect((await db.query<{ n: number }>("select count(*)::int n from genres")).rows[0].n).toBeGreaterThan(20);
    expect((await db.query<{ n: number }>("select count(*)::int n from job_schedules")).rows[0].n).toBe(9);
    expect((await db.query<{ n: number }>("select count(*)::int n from video_sources")).rows[0].n).toBe(2);
  });
  it("profile is created for new users (trigger)", async () => {
    await db.exec(`create trigger on_auth_user_created2 after insert on auth.users for each row execute function public.handle_new_user();
      insert into auth.users (id,email) values ('33333333-3333-3333-3333-333333333333','new@x.test');`);
    expect((await db.query("select * from profiles where id='33333333-3333-3333-3333-333333333333'")).rows).toHaveLength(1);
  });
});

describe("search_titles", () => {
  it("finds by text, ranks, and excludes unpublished", async () => {
    const r = await as(null, "select * from search_titles(q => 'matrix')");
    expect(r.rows.map((x: any) => x.title)).toEqual(expect.arrayContaining(["The Matrix", "The Matrix Reloaded"]));
    expect(r.rows.some((x: any) => x.title === "Hidden Movie")).toBe(false);
  });
  it("tolerates typos via trigram similarity", async () => {
    const r = await as(null, "select * from search_titles(q => 'matirx')");
    expect(r.rows.map((x: any) => x.title)).toContain("The Matrix");
  });
  it("filters by genre/year/rating/kind and paginates with total_count", async () => {
    const g = await as(null, "select * from search_titles(kinds => '{movie}', genre_id => 878, sort => 'rating')");
    expect(g.rows.map((x: any) => x.title)).toEqual(["Inception", "The Matrix", "The Matrix Reloaded"]);
    expect(Number((g.rows[0] as any).total_count)).toBe(3);
    const y = await as(null, "select * from search_titles(kinds => '{movie}', year_from => 2009)");
    expect(y.rows.map((x: any) => x.title)).toEqual(["Inception", "Sintel"]);
    const rt = await as(null, "select * from search_titles(min_rating => 8.3)");
    expect(rt.rows.map((x: any) => x.title).sort()).toEqual(["Game of Thrones", "Inception", "One Piece"].sort());
    const page2 = await as(null, "select * from search_titles(kinds => '{movie}', lim => 1, skip => 1, sort => 'popularity')");
    expect(page2.rows).toHaveLength(1);
    const anime = await as(null, "select * from search_titles(q => 'piece', kinds => '{anime}')");
    expect((anime.rows[0] as any).media_type).toBe("anime");
    expect(Number((anime.rows[0] as any).media_id)).toBe(21);
    expect(Number((anime.rows[0] as any).rating)).toBe(8.8);
  });
});

describe("row level security", () => {
  it("catalog is public-read but not public-write", async () => {
    expect((await as(null, "select id from movies")).rows).toHaveLength(5);
    await expect(as(U1, "insert into movies (id,title) values (5,'x')")).rejects.toThrow();
    expect((await as(U1, "update movies set title='hacked' where id=603 returning id")).rows).toHaveLength(0);
    expect((await as(ADMIN, "select id from movies")).rows).toHaveLength(6); // admin sees unpublished
  });
  it("users only see and write their own library", async () => {
    await as(U1, "insert into watchlists (user_id,media_type,media_id,title) values ($1,'movie',603,'The Matrix')", [U1]);
    expect((await as(U1, "select * from watchlists")).rows).toHaveLength(1);
    expect((await as(U2, "select * from watchlists")).rows).toHaveLength(0);
    await expect(as(U2, "insert into watchlists (user_id,media_type,media_id,title) values ($1,'movie',1,'x')", [U1])).rejects.toThrow();
    expect((await as(U2, "delete from watchlists returning *")).rows).toHaveLength(0);
    expect((await as(ADMIN, "select * from watchlists")).rows).toHaveLength(1);
  });
  it("watch_history upserts progress per episode", async () => {
    const q = "insert into watch_history (user_id,media_type,media_id,season,episode,title,progress_seconds) values ($1,'tv',1399,1,2,'GoT',$2) on conflict (user_id,media_type,media_id,season,episode) do update set progress_seconds=excluded.progress_seconds";
    await as(U1, q, [U1, 100]); await as(U1, q, [U1, 250]);
    const r = await as(U1, "select progress_seconds from watch_history where media_id=1399");
    expect(r.rows).toEqual([{ progress_seconds: 250 }]);
  });
  it("operational tables are admin-only", async () => {
    await db.exec("insert into system_logs (level,source,message) values ('error','t','boom')");
    expect((await as(U1, "select * from system_logs")).rows).toHaveLength(0);
    expect((await as(null, "select * from sync_jobs")).rows).toHaveLength(0);
    expect((await as(ADMIN, "select * from system_logs")).rows).toHaveLength(1);
    expect((await as(U1, "update job_schedules set enabled=false returning *")).rows).toHaveLength(0);
    expect((await as(U1, "select * from admin_users")).rows).toHaveLength(0);
    await expect(as(U1, "insert into admin_users (user_id) values ($1)", [U1])).rejects.toThrow();
  });
  it("settings: only public.* keys are visible to anonymous users", async () => {
    const r = await as(null, "select key from settings");
    expect(r.rows.every((x: any) => x.key.startsWith("public."))).toBe(true);
    expect(r.rows.length).toBeGreaterThan(0);
  });
  it("reports: must be filed as yourself; only admins can triage", async () => {
    await as(U1, "insert into reports (user_id,reason) values ($1,'broken')", [U1]);
    await expect(as(U1, "insert into reports (user_id,reason) values ($1,'broken')", [U2])).rejects.toThrow();
    await expect(as(null, "insert into reports (reason) values ('broken')")).rejects.toThrow();
    expect((await as(U1, "update reports set status='resolved' returning *")).rows).toHaveLength(0);
    expect((await as(ADMIN, "update reports set status='resolved' returning *")).rows).toHaveLength(1);
  });
  it("disabled sources and providers are hidden from the public", async () => {
    await db.exec("update video_sources set active=false where media_id=45745");
    const r = await as(null, "select media_id from video_sources");
    expect(r.rows.map((x: any) => String(x.media_id))).toEqual(["10378"]);
  });
  it("recommendations: callable only through my_recommendations", async () => {
    await expect(as(U1, "select * from recommend_for_user($1, 5)", [U2])).rejects.toThrow();
    await as(U1, "insert into favourites (user_id,media_type,media_id,title) values ($1,'movie',603,'The Matrix')", [U1]);
    await db.exec("update movies set vote_count = 500 where id in (604,27205)");
    const r = await as(U1, "select * from my_recommendations(10)");
    const ids = r.rows.map((x: any) => String(x.media_id));
    expect(ids).not.toContain("603"); // already saved
    expect(ids).toEqual(expect.arrayContaining(["604", "27205"]));
    expect((await as(null, "select * from my_recommendations(10)").catch(() => ({ rows: [] }))).rows).toHaveLength(0);
  });
});
