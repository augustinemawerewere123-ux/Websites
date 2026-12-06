import type { SupabaseClient } from "@supabase/supabase-js";
import { mapAnime } from "@/lib/anilist";
import { mapEpisodes, mapMovie, mapTv, movieDetails, tvDetails, tvSeason } from "@/lib/tmdb";
import { chunk, slugify } from "./util";

type Credits = ReturnType<typeof mapMovie>["credits"];

async function upsertGenres(db: SupabaseClient, genres: { id: number; name: string }[]) {
  if (!genres.length) return;
  const { error } = await db.from("genres").upsert(genres.map((g) => ({ id: g.id, name: g.name, slug: slugify(g.name) })), { onConflict: "id" });
  if (error) throw error;
}

async function replaceCredits(db: SupabaseClient, mediaType: "movie" | "tv", mediaId: number, credits: Credits) {
  if (!credits.length) return;
  const people = new Map<number, any>();
  credits.forEach((c) => people.set(c.person.id, c.person));
  for (const part of chunk([...people.values()], 200)) {
    const { error } = await db.from("people").upsert(part, { onConflict: "id" });
    if (error) throw error;
  }
  const seen = new Set<string>();
  const rows = credits
    .map((c) => ({ media_type: mediaType, media_id: mediaId, person_id: c.person.id, kind: c.kind, character: c.character, job: c.job, sort_order: c.sort_order }))
    .filter((r) => {
      const k = `${r.person_id}|${r.kind}|${r.job}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  await db.from("credits").delete().eq("media_type", mediaType).eq("media_id", mediaId);
  const { error } = await db.from("credits").insert(rows);
  if (error) throw error;
}

/** Imports (or refreshes) a movie. Idempotent: primary key = TMDB id, so duplicates cannot occur. */
export async function importMovie(db: SupabaseClient, tmdbId: number, lang = "en-US"): Promise<{ created: boolean; title: string }> {
  const raw = await movieDetails(tmdbId, lang);
  const m = mapMovie(raw);
  const { data: existing } = await db.from("movies").select("id").eq("id", tmdbId).maybeSingle();
  await upsertGenres(db, m.genres);
  const { error } = await db.from("movies").upsert(m.row, { onConflict: "id" });
  if (error) throw error;
  await db.from("movie_genres").delete().eq("movie_id", tmdbId);
  if (m.genreIds.length) {
    const { error: e2 } = await db.from("movie_genres").insert(m.genreIds.map((g: number) => ({ movie_id: tmdbId, genre_id: g })));
    if (e2) throw e2;
  }
  await replaceCredits(db, "movie", tmdbId, m.credits);
  return { created: !existing, title: m.row.title };
}

export async function importSeason(db: SupabaseClient, showId: number, seasonNumber: number, lang = "en-US"): Promise<number> {
  const raw = await tvSeason(showId, seasonNumber, lang);
  const eps = mapEpisodes(showId, raw);
  for (const part of chunk(eps, 200)) {
    const { error } = await db.from("episodes").upsert(part, { onConflict: "show_id,season_number,episode_number" });
    if (error) throw error;
  }
  return eps.length;
}

/**
 * Imports a TV show with its season list. `seasonsToLoad`: "latest" imports the newest season plus season 1,
 * "all" imports everything, or give explicit season numbers.
 */
export async function importTv(
  db: SupabaseClient,
  tmdbId: number,
  opts: { lang?: string; seasons?: "latest" | "all" | number[] | "none" } = {},
): Promise<{ created: boolean; name: string; episodes: number }> {
  const lang = opts.lang ?? "en-US";
  const raw = await tvDetails(tmdbId, lang);
  const t = mapTv(raw);
  const { data: existing } = await db.from("tv_shows").select("id").eq("id", tmdbId).maybeSingle();
  await upsertGenres(db, t.genres);
  const { error } = await db.from("tv_shows").upsert(t.row, { onConflict: "id" });
  if (error) throw error;
  await db.from("tv_genres").delete().eq("show_id", tmdbId);
  if (t.genreIds.length) {
    const { error: e2 } = await db.from("tv_genres").insert(t.genreIds.map((g: number) => ({ show_id: tmdbId, genre_id: g })));
    if (e2) throw e2;
  }
  if (t.seasons.length) {
    const { error: e3 } = await db.from("seasons").upsert(t.seasons, { onConflict: "show_id,season_number" });
    if (e3) throw e3;
  }
  await replaceCredits(db, "tv", tmdbId, t.credits);

  const nums = t.seasons.map((s: any) => s.season_number as number).filter((n: number) => n > 0).sort((a: number, b: number) => a - b);
  const mode = opts.seasons ?? "latest";
  const toLoad =
    mode === "none" ? [] : mode === "all" ? nums : Array.isArray(mode) ? mode.filter((n) => nums.includes(n)) : [...new Set([nums[0], nums[nums.length - 1]].filter((n) => n !== undefined))];
  let episodes = 0;
  for (const n of toLoad) episodes += await importSeason(db, tmdbId, n, lang);
  return { created: !existing, name: t.row.name, episodes };
}

export async function importAnime(db: SupabaseClient, media: any): Promise<boolean> {
  const row = mapAnime(media);
  const { data: existing } = await db.from("anime").select("id").eq("id", row.id).maybeSingle();
  const { error } = await db.from("anime").upsert(row, { onConflict: "id" });
  if (error) throw error;
  return !existing;
}
