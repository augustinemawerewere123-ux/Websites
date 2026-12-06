import { after } from "next/server";
import { FAST, animeById, animePage, animeSearch, mapAnime } from "@/lib/anilist";
import { cached } from "@/lib/cache";
import { hasServiceRole, hasSupabase, hasTmdb } from "@/lib/env";
import { stripHtml, year } from "@/lib/image";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { importMovie, importSeason, importTv } from "@/lib/sync/importers";
import { MOVIE_LISTS, TV_LISTS, mapMovie, mapTv, movieDetails, personDetails, searchMulti, tmdb, tvDetails, tvSeason, type TmdbListItem } from "@/lib/tmdb";
import type { AnimeDetail, Card, EpisodeRow, MediaType, MovieDetail, Person, SeasonRow, TvDetail } from "@/lib/types";

const today = () => new Date().toISOString().slice(0, 10);

// ───────────── card mappers ─────────────
export const cardFromTmdb = (r: TmdbListItem, type?: MediaType): Card => {
  const t = (type ?? (r.media_type === "tv" ? "tv" : "movie")) as MediaType;
  return { type: t, id: r.id, title: (t === "movie" ? r.title : r.name) ?? r.title ?? r.name ?? "Untitled", poster: r.poster_path, backdrop: r.backdrop_path, year: year(r.release_date ?? r.first_air_date), rating: r.vote_average ?? 0, overview: r.overview };
};
const cardFromMovie = (r: any): Card => ({ type: "movie", id: r.id, title: r.title, poster: r.poster_path, backdrop: r.backdrop_path, year: year(r.release_date), rating: Number(r.vote_average), overview: r.overview });
const cardFromTv = (r: any): Card => ({ type: "tv", id: r.id, title: r.name, poster: r.poster_path, backdrop: r.backdrop_path, year: year(r.first_air_date), rating: Number(r.vote_average), overview: r.overview });
const cardFromAnime = (r: any): Card => ({ type: "anime", id: r.id, title: r.title_english ?? r.title_romaji, poster: r.cover_image, backdrop: r.banner_image, year: r.season_year, rating: (r.average_score ?? 0) / 10, overview: stripHtml(r.description) });

const db = () => createPublicClient();
const dbReady = () => hasSupabase();

// ───────────── curated lists ─────────────
export type ListKey = keyof typeof MOVIE_LISTS | keyof typeof TV_LISTS | "anime_trending" | "anime_popular" | "anime_airing" | "anime_top" | "recently_added";

export const LIST_META: Record<string, { title: string; type: MediaType | "mixed" }> = {
  trending_movies: { title: "Trending Movies", type: "movie" },
  popular_movies: { title: "Popular Movies", type: "movie" },
  top_rated_movies: { title: "Top Rated Movies", type: "movie" },
  upcoming_movies: { title: "Upcoming Movies", type: "movie" },
  now_playing: { title: "Latest Releases", type: "movie" },
  trending_tv: { title: "Trending TV", type: "tv" },
  popular_tv: { title: "Popular TV Series", type: "tv" },
  top_rated_tv: { title: "Top Rated TV", type: "tv" },
  airing_tv: { title: "Airing Now", type: "tv" },
  anime_trending: { title: "Trending Anime", type: "anime" },
  anime_popular: { title: "Popular Anime", type: "anime" },
  anime_airing: { title: "Airing Anime", type: "anime" },
  anime_top: { title: "Top Anime", type: "anime" },
  recently_added: { title: "Recently Added", type: "mixed" },
};

async function liveList(key: string, page = 1): Promise<Card[]> {
  if (!hasTmdb() && !key.startsWith("anime")) return [];
  if (key in MOVIE_LISTS) return (await (MOVIE_LISTS as any)[key](page)).results.map((r: TmdbListItem) => cardFromTmdb(r, "movie"));
  if (key in TV_LISTS) return (await (TV_LISTS as any)[key](page)).results.map((r: TmdbListItem) => cardFromTmdb(r, "tv"));
  if (key.startsWith("anime")) {
    const sort = key === "anime_top" ? "SCORE_DESC" : key === "anime_trending" ? "TRENDING_DESC" : "POPULARITY_DESC";
    const p = await animePage(page, 25, sort, key === "anime_airing" ? "RELEASING" : undefined, FAST);
    return p.media.filter((m: any) => !m.isAdult).map((m: any) => cardFromAnime(mapAnime(m)));
  }
  return [];
}

/** Reads a curated list from Postgres (filled by the sync jobs); falls back to live APIs when still empty. */
export async function getList(key: string, limit = 20, page = 1): Promise<Card[]> {
  if (key === "recently_added") return getRecentlyAdded(limit);
  const type = (LIST_META[key]?.type ?? "movie") as MediaType;
  if (dbReady()) {
    try {
      const from = (page - 1) * limit;
      const { data: entries } = await db().from("list_entries").select("media_id,rank").eq("list_key", key).order("rank").range(from, from + limit - 1);
      if (entries?.length) {
        const ids = entries.map((e: any) => e.media_id);
        const table = type === "movie" ? "movies" : type === "tv" ? "tv_shows" : "anime";
        const { data: rows } = await db().from(table).select("*").in("id", ids).eq("published", true);
        const byId = new Map((rows ?? []).map((r: any) => [r.id, r]));
        const mapper = type === "movie" ? cardFromMovie : type === "tv" ? cardFromTv : cardFromAnime;
        const cards = ids.map((id: number) => byId.get(id)).filter(Boolean).map(mapper);
        if (cards.length) return cards;
      }
    } catch (e) { console.error("getList db", key, e); }
  }
  try { return (await liveList(key, page)).slice(0, limit); } catch (e) { console.error("getList live", key, e); return []; }
}

async function getRecentlyAdded(limit: number): Promise<Card[]> {
  if (!dbReady()) return [];
  const [m, t] = await Promise.all([
    db().from("movies").select("*").eq("published", true).not("poster_path", "is", null).order("created_at", { ascending: false }).limit(limit),
    db().from("tv_shows").select("*").eq("published", true).not("poster_path", "is", null).order("created_at", { ascending: false }).limit(limit),
  ]);
  const all = [...(m.data ?? []).map((r: any) => ({ c: cardFromMovie(r), at: r.created_at })), ...(t.data ?? []).map((r: any) => ({ c: cardFromTv(r), at: r.created_at }))];
  return all.sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, limit).map((x) => x.c);
}

export interface HomeData {
  hero: Card[]; trending: Card[]; popular: Card[]; latest: Card[]; upcoming: Card[]; topRated: Card[];
  popularTv: Card[]; recent: Card[]; anime: Card[]; top10: Card[]; genres: { id: number; name: string }[]; byGenre: { genre: { id: number; name: string }; items: Card[] }[];
}

export async function getHome(): Promise<HomeData> {
  return cached("home:v1", 300, async () => {
    const [trending, popular, latest, upcoming, topRated, popularTv, recent, anime, genres] = await Promise.all([
      getList("trending_movies", 20), getList("popular_movies", 20), getList("now_playing", 20), getList("upcoming_movies", 20),
      getList("top_rated_movies", 20), getList("popular_tv", 20), getList("recently_added", 20), getList("anime_trending", 20), getGenres(),
    ]);
    const picks = genres.filter((g) => [28, 35, 878, 27].includes(g.id));
    const byGenre = await Promise.all(picks.map(async (g) => ({ genre: g, items: (await searchTitles({ genre: g.id, kinds: ["movie"], sort: "popularity", limit: 18 })).items })));
    return { hero: trending.filter((c) => c.backdrop).slice(0, 6), trending, popular, latest, upcoming, topRated, popularTv, recent, anime, top10: trending.slice(0, 10), genres, byGenre: byGenre.filter((b) => b.items.length) };
  }, (h) => h.trending.length > 0);
}

export async function getGenres(): Promise<{ id: number; name: string }[]> {
  return cached("genres:v1", 3600, async () => {
    if (dbReady()) {
      const { data } = await db().from("genres").select("id,name").order("name");
      if (data?.length) return data as { id: number; name: string }[];
    }
    return [];
  }, (g) => g.length > 0);
}

// ───────────── search ─────────────
export interface SearchParams {
  q?: string; kinds?: MediaType[]; genre?: number; yearFrom?: number; yearTo?: number; rating?: number; lang?: string;
  sort?: "popularity" | "rating" | "newest" | "relevance"; page?: number; limit?: number;
}
export interface SearchResult { items: Card[]; total: number; people: Person[] }

export async function searchTitles(p: SearchParams): Promise<SearchResult> {
  const limit = p.limit ?? 24;
  const page = Math.max(1, p.page ?? 1);
  const kinds = p.kinds?.length ? p.kinds : (["movie", "tv", "anime"] as MediaType[]);
  const q = p.q?.trim() || null;
  if (dbReady()) {
    try {
      const { data, error } = await db().rpc("search_titles", {
        q, kinds, genre_id: p.genre ?? null, year_from: p.yearFrom ?? null, year_to: p.yearTo ?? null, min_rating: p.rating ?? null,
        lang: p.lang ?? null, sort: q && !p.sort ? "relevance" : (p.sort ?? "popularity"), lim: limit, skip: (page - 1) * limit,
      });
      if (error) throw error;
      if (data?.length || page > 1 || (await hasAnyTitles())) {
        return {
          items: (data ?? []).map((r: any): Card => ({ type: r.media_type, id: r.media_id, title: r.title, poster: r.poster, backdrop: r.backdrop, year: r.year, rating: Number(r.rating ?? 0), overview: r.overview })),
          total: data?.[0]?.total_count ?? 0,
          people: q ? await searchPeople(q) : [],
        };
      }
    } catch (e) { console.error("search db", e); }
  }
  return liveSearch(p, q, kinds, page);
}

const hasAnyTitles = () => cached("has-titles", 120, async () => {
  const { count } = await db().from("movies").select("id", { count: "exact", head: true });
  return (count ?? 0) > 0;
});

async function liveSearch(p: SearchParams, q: string | null, kinds: MediaType[], page: number): Promise<SearchResult> {
  const items: Card[] = [];
  let total = 0;
  if (hasTmdb()) {
    if (q) {
      const r = await searchMulti(q, page);
      total = r.total_results;
      r.results.filter((x: any) => (x.media_type === "movie" || x.media_type === "tv") && kinds.includes(x.media_type)).forEach((x: any) => items.push(cardFromTmdb(x)));
    } else {
      const base = { page, sort_by: p.sort === "rating" ? "vote_average.desc" : p.sort === "newest" ? "primary_release_date.desc" : "popularity.desc", with_genres: p.genre, "vote_average.gte": p.rating, "vote_count.gte": p.sort === "rating" ? 300 : undefined, with_original_language: p.lang };
      const { discoverMovies, discoverTv } = await import("@/lib/tmdb");
      if (kinds.includes("movie")) { const r = await discoverMovies({ ...base, "primary_release_date.gte": p.yearFrom ? `${p.yearFrom}-01-01` : undefined, "primary_release_date.lte": p.yearTo ? `${p.yearTo}-12-31` : undefined }); total += r.total_results; r.results.forEach((x) => items.push(cardFromTmdb(x, "movie"))); }
      if (kinds.includes("tv")) { const r = await discoverTv({ ...base, sort_by: String(base.sort_by).replace("primary_release_date", "first_air_date"), "first_air_date.gte": p.yearFrom ? `${p.yearFrom}-01-01` : undefined, "first_air_date.lte": p.yearTo ? `${p.yearTo}-12-31` : undefined }); total += r.total_results; r.results.forEach((x) => items.push(cardFromTmdb(x, "tv"))); }
    }
  }
  if (q && kinds.includes("anime") && page === 1) {
    try { (await animeSearch(q, 10)).forEach((m: any) => items.push(cardFromAnime(mapAnime(m)))); } catch { /* optional */ }
  }
  return { items, total, people: q ? await searchPeople(q) : [] };
}

export async function searchPeople(q: string, limit = 8): Promise<Person[]> {
  const out = new Map<number, Person>();
  if (dbReady()) {
    const { data } = await db().from("people").select("id,name,profile_path,known_for_department").or(`name.ilike.%${q.replace(/[%,()]/g, " ")}%`).order("popularity", { ascending: false }).limit(limit);
    (data ?? []).forEach((r: any) => out.set(r.id, { id: r.id, name: r.name, profile: r.profile_path, job: r.known_for_department }));
  }
  if (hasTmdb() && out.size < limit) {
    try {
      const r = await tmdb<any>("/search/person", { query: q, include_adult: false });
      r.results.slice(0, limit).forEach((x: any) => out.has(x.id) || out.set(x.id, { id: x.id, name: x.name, profile: x.profile_path, job: x.known_for_department }));
    } catch { /* optional */ }
  }
  return [...out.values()].slice(0, limit);
}

export async function suggest(q: string): Promise<{ titles: Card[]; people: Person[] }> {
  const key = `suggest:${q.toLowerCase()}`;
  return cached(key, 120, async () => {
    const r = await searchTitles({ q, limit: 6, sort: "relevance" });
    return { titles: r.items.slice(0, 6), people: r.people.slice(0, 3) };
  });
}

// ───────────── detail: movie ─────────────
const toPerson = (c: any): Person => ({ id: c.person?.id ?? c.people?.id, name: c.person?.name ?? c.people?.name, profile: c.person?.profile_path ?? c.people?.profile_path ?? null, character: c.character || null, job: c.job || null });

function movieFromParts(row: any, genres: { id: number; name: string }[], credits: any[], similar: Card[]): MovieDetail {
  const cast = credits.filter((c) => c.kind === "cast").sort((a, b) => a.sort_order - b.sort_order).map(toPerson);
  return {
    id: row.id, title: row.title, tagline: row.tagline, overview: row.overview, poster: row.poster_path, backdrop: row.backdrop_path, logo: row.logo_path,
    releaseDate: row.release_date, runtime: row.runtime, rating: Number(row.vote_average), votes: row.vote_count, language: row.original_language, status: row.status,
    genres, trailerKey: row.trailer_key, director: row.director, cast, similar,
  };
}

export async function getMovie(id: number): Promise<MovieDetail | null> {
  return cached(`movie:${id}`, 600, async () => {
    if (dbReady()) {
      const d = await readMovieFromDb(id);
      if (d && d.overview && d.poster) return d;
    }
    if (!hasTmdb()) return null;
    try {
      if (hasServiceRole()) {
        await importMovie(createAdminClient(), id);
        const d = await readMovieFromDb(id);
        if (d) return d;
      }
      const raw = await movieDetails(id);
      const m = mapMovie(raw);
      return movieFromParts(m.row, m.genres, m.credits.map((c) => ({ ...c, people: c.person })), (raw.similar?.results ?? []).slice(0, 18).map((r: TmdbListItem) => cardFromTmdb(r, "movie")));
    } catch (e) { console.error("getMovie", id, e); return null; }
  });
}

async function readMovieFromDb(id: number): Promise<MovieDetail | null> {
  const { data: row } = await db().from("movies").select("*").eq("id", id).eq("published", true).maybeSingle();
  if (!row) return null;
  const [g, c] = await Promise.all([
    db().from("movie_genres").select("genres(id,name)").eq("movie_id", id),
    db().from("credits").select("kind,character,job,sort_order,people(id,name,profile_path)").eq("media_type", "movie").eq("media_id", id),
  ]);
  const genres = (g.data ?? []).map((x: any) => x.genres).filter(Boolean);
  let similar: Card[] = [];
  if (genres[0]) {
    const s = await searchTitles({ genre: genres[0].id, kinds: ["movie"], limit: 19 });
    similar = s.items.filter((x) => x.id !== id).slice(0, 18);
  }
  return movieFromParts(row, genres, c.data ?? [], similar);
}

// ───────────── detail: TV ─────────────
function tvFromParts(row: any, genres: { id: number; name: string }[], seasons: SeasonRow[], credits: any[], similar: Card[]): TvDetail {
  return {
    id: row.id, name: row.name, tagline: row.tagline, overview: row.overview, poster: row.poster_path, backdrop: row.backdrop_path, logo: row.logo_path,
    firstAirDate: row.first_air_date, lastAirDate: row.last_air_date, rating: Number(row.vote_average), votes: row.vote_count, language: row.original_language,
    status: row.status, genres, trailerKey: row.trailer_key, creators: row.creators ?? [], networks: row.networks ?? [], episodeRunTime: row.episode_run_time,
    seasons, cast: credits.filter((c) => c.kind === "cast").sort((a, b) => a.sort_order - b.sort_order).map(toPerson), similar,
  };
}
const seasonRow = (s: any): SeasonRow => ({ season: s.season_number, name: s.name, overview: s.overview, poster: s.poster_path, airDate: s.air_date, episodeCount: s.episode_count });

export async function getTv(id: number): Promise<TvDetail | null> {
  return cached(`tv:${id}`, 600, async () => {
    if (dbReady()) { const d = await readTvFromDb(id); if (d && d.overview && d.poster) return d; }
    if (!hasTmdb()) return null;
    try {
      if (hasServiceRole()) {
        await importTv(createAdminClient(), id, { seasons: "latest" });
        const d = await readTvFromDb(id);
        if (d) return d;
      }
      const raw = await tvDetails(id);
      const t = mapTv(raw);
      return tvFromParts(t.row, t.genres, t.seasons.map(seasonRow), t.credits.map((c) => ({ ...c, people: c.person })), (raw.similar?.results ?? []).slice(0, 18).map((r: TmdbListItem) => cardFromTmdb(r, "tv")));
    } catch (e) { console.error("getTv", id, e); return null; }
  });
}

async function readTvFromDb(id: number): Promise<TvDetail | null> {
  const { data: row } = await db().from("tv_shows").select("*").eq("id", id).eq("published", true).maybeSingle();
  if (!row) return null;
  const [g, s, c] = await Promise.all([
    db().from("tv_genres").select("genres(id,name)").eq("show_id", id),
    db().from("seasons").select("*").eq("show_id", id).order("season_number"),
    db().from("credits").select("kind,character,job,sort_order,people(id,name,profile_path)").eq("media_type", "tv").eq("media_id", id),
  ]);
  const genres = (g.data ?? []).map((x: any) => x.genres).filter(Boolean);
  let similar: Card[] = [];
  if (genres[0]) similar = (await searchTitles({ genre: genres[0].id, kinds: ["tv"], limit: 19 })).items.filter((x) => x.id !== id).slice(0, 18);
  return tvFromParts(row, genres, (s.data ?? []).map(seasonRow), c.data ?? [], similar);
}

export async function getEpisodes(showId: number, season: number): Promise<EpisodeRow[]> {
  const toRow = (e: any): EpisodeRow => ({ season: e.season_number, episode: e.episode_number, name: e.name, overview: e.overview, still: e.still_path, airDate: e.air_date, runtime: e.runtime, rating: Number(e.vote_average) });
  if (dbReady()) {
    const read = async () => (await db().from("episodes").select("*").eq("show_id", showId).eq("season_number", season).order("episode_number")).data ?? [];
    let rows = await read();
    if (!rows.length && hasTmdb() && hasServiceRole()) {
      try { await importSeason(createAdminClient(), showId, season); rows = await read(); } catch (e) { console.error("lazy season", e); }
    }
    if (rows.length) return rows.map(toRow);
  }
  if (!hasTmdb()) return [];
  try {
    const raw = await cached(`season:${showId}:${season}`, 900, () => tvSeason(showId, season));
    return (raw.episodes ?? []).map((e: any) => toRow(e));
  } catch { return []; }
}

// ───────────── detail: anime ─────────────
export async function getAnime(id: number): Promise<AnimeDetail | null> {
  return cached(`anime:${id}`, 600, async () => {
    let row: any = null;
    if (dbReady()) row = (await db().from("anime").select("*").eq("id", id).eq("published", true).maybeSingle()).data;
    if (!row) {
      try {
        const media = await animeById(id, FAST);
        if (!media || media.isAdult) return null;
        row = mapAnime(media);
        if (hasServiceRole()) after(async () => { await createAdminClient().from("anime").upsert(row, { onConflict: "id" }); });
      } catch { return null; }
    }
    return {
      id: row.id, title: row.title_english ?? row.title_romaji, titleNative: row.title_native, description: stripHtml(row.description), cover: row.cover_image, banner: row.banner_image, color: row.color,
      format: row.format, status: row.status, season: row.season, seasonYear: row.season_year, episodes: row.episodes, duration: row.duration, score: (row.average_score ?? 0) / 10,
      genres: row.genres ?? [], studios: row.studios ?? [], trailerKey: row.trailer_site === "youtube" ? row.trailer_id : null, nextEpisode: row.next_airing_episode, nextAiringAt: row.next_airing_at,
    };
  });
}

// ───────────── people ─────────────
export async function getPerson(id: number) {
  return cached(`person:${id}`, 3600, async () => {
    if (!hasTmdb()) {
      if (!dbReady()) return null;
      const { data } = await db().from("people").select("*").eq("id", id).maybeSingle();
      return data ? { id, name: data.name, profile: data.profile_path, bio: data.biography, birthday: data.birthday, birthplace: data.place_of_birth, department: data.known_for_department, credits: [] as Card[] } : null;
    }
    try {
      const p = await personDetails(id);
      const seen = new Set<string>();
      const credits = [...(p.combined_credits?.cast ?? []), ...(p.combined_credits?.crew ?? []).filter((c: any) => c.job === "Director")]
        .filter((c: any) => (c.media_type === "movie" || c.media_type === "tv") && c.poster_path)
        .sort((a: any, b: any) => (b.popularity ?? 0) - (a.popularity ?? 0))
        .filter((c: any) => { const k = `${c.media_type}${c.id}`; if (seen.has(k)) return false; seen.add(k); return true; })
        .slice(0, 36).map((c: any) => cardFromTmdb(c));
      return { id, name: p.name as string, profile: p.profile_path as string | null, bio: p.biography as string | null, birthday: p.birthday as string | null, birthplace: p.place_of_birth as string | null, department: p.known_for_department as string | null, credits };
    } catch { return null; }
  });
}

// ───────────── sitemap helpers ─────────────
export async function topIdsForSitemap(limit = 500) {
  if (!dbReady()) return { movies: [] as number[], tv: [] as number[], anime: [] as number[] };
  const [m, t, a] = await Promise.all([
    db().from("movies").select("id").eq("published", true).order("popularity", { ascending: false }).limit(limit),
    db().from("tv_shows").select("id").eq("published", true).order("popularity", { ascending: false }).limit(limit),
    db().from("anime").select("id").eq("published", true).order("popularity", { ascending: false }).limit(limit),
  ]);
  return { movies: (m.data ?? []).map((r: any) => r.id), tv: (t.data ?? []).map((r: any) => r.id), anime: (a.data ?? []).map((r: any) => r.id) };
}
export { today };
