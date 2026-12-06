import { serverEnv } from "@/lib/env";
import { fetchWithRetry } from "@/lib/http";

/**
 * TMDB v3 client. Auth via v4 "Read Access Token" (preferred) or v3 api_key.
 * Attribution: "This product uses the TMDB API but is not endorsed or certified by TMDB." (see footer)
 */
const BASE = process.env.TMDB_API_BASE ?? "https://api.themoviedb.org/3"; // override only for local mocks / a caching proxy

export type Params = Record<string, string | number | boolean | undefined>;

export async function tmdb<T = any>(path: string, params: Params = {}, language = "en-US"): Promise<T> {
  const { tmdbToken, tmdbKey } = serverEnv();
  if (!tmdbToken && !tmdbKey) throw new Error("TMDB credentials not configured (TMDB_READ_ACCESS_TOKEN)");
  const url = new URL(BASE + path);
  url.searchParams.set("language", language);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  if (!tmdbToken) url.searchParams.set("api_key", tmdbKey);
  const res = await fetchWithRetry(
    url.toString(),
    { headers: tmdbToken ? { Authorization: `Bearer ${tmdbToken}`, accept: "application/json" } : { accept: "application/json" } },
    { retries: 3 },
  );
  return (await res.json()) as T;
}

// ── Raw shapes (only the fields we use) ──
export interface TmdbListItem {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average: number;
  vote_count?: number;
  popularity?: number;
  media_type?: string;
  genre_ids?: number[];
  original_language?: string;
}
export interface TmdbPaged<T> { page: number; total_pages: number; total_results: number; results: T[] }

export const MOVIE_LISTS = {
  trending_movies: (p: number) => tmdb<TmdbPaged<TmdbListItem>>("/trending/movie/week", { page: p }),
  popular_movies: (p: number) => tmdb<TmdbPaged<TmdbListItem>>("/movie/popular", { page: p }),
  top_rated_movies: (p: number) => tmdb<TmdbPaged<TmdbListItem>>("/movie/top_rated", { page: p }),
  upcoming_movies: (p: number) => tmdb<TmdbPaged<TmdbListItem>>("/movie/upcoming", { page: p }),
  now_playing: (p: number) => tmdb<TmdbPaged<TmdbListItem>>("/movie/now_playing", { page: p }),
} as const;

export const TV_LISTS = {
  trending_tv: (p: number) => tmdb<TmdbPaged<TmdbListItem>>("/trending/tv/week", { page: p }),
  popular_tv: (p: number) => tmdb<TmdbPaged<TmdbListItem>>("/tv/popular", { page: p }),
  top_rated_tv: (p: number) => tmdb<TmdbPaged<TmdbListItem>>("/tv/top_rated", { page: p }),
  airing_tv: (p: number) => tmdb<TmdbPaged<TmdbListItem>>("/tv/on_the_air", { page: p }),
} as const;

export type ListKey = keyof typeof MOVIE_LISTS | keyof typeof TV_LISTS | "anime_trending" | "anime_popular" | "anime_airing" | "anime_top";

export const movieDetails = (id: number, lang = "en-US") =>
  tmdb<any>(`/movie/${id}`, { append_to_response: "credits,videos,similar,external_ids,images", include_image_language: "en,null" }, lang);
export const tvDetails = (id: number, lang = "en-US") =>
  tmdb<any>(`/tv/${id}`, { append_to_response: "credits,videos,similar,external_ids,images", include_image_language: "en,null" }, lang);
export const tvSeason = (id: number, season: number, lang = "en-US") => tmdb<any>(`/tv/${id}/season/${season}`, {}, lang);
export const personDetails = (id: number) => tmdb<any>(`/person/${id}`, { append_to_response: "combined_credits" });
export const genreList = async () => {
  const [m, t] = await Promise.all([tmdb<{ genres: { id: number; name: string }[] }>("/genre/movie/list"), tmdb<{ genres: { id: number; name: string }[] }>("/genre/tv/list")]);
  const map = new Map<number, string>();
  [...m.genres, ...t.genres].forEach((g) => map.set(g.id, g.name));
  return [...map].map(([id, name]) => ({ id, name }));
};
export const discoverMovies = (params: Params) => tmdb<TmdbPaged<TmdbListItem>>("/discover/movie", params);
export const discoverTv = (params: Params) => tmdb<TmdbPaged<TmdbListItem>>("/discover/tv", params);
export const searchMulti = (query: string, page = 1) => tmdb<TmdbPaged<any>>("/search/multi", { query, page, include_adult: false });
export const changesMovies = (start: string) => tmdb<TmdbPaged<{ id: number }>>("/movie/changes", { start_date: start });

// ── Mappers: raw TMDB → DB rows ──
const pickTrailer = (videos: any): string | null => {
  const list: any[] = videos?.results ?? [];
  const yt = list.filter((v) => v.site === "YouTube");
  return (yt.find((v) => v.type === "Trailer" && v.official) ?? yt.find((v) => v.type === "Trailer") ?? yt.find((v) => v.type === "Teaser") ?? yt[0])?.key ?? null;
};
const pickLogo = (images: any): string | null => images?.logos?.find((l: any) => l.iso_639_1 === "en")?.file_path ?? images?.logos?.[0]?.file_path ?? null;
const dateOrNull = (d?: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);

export function mapMovie(d: any) {
  const director = d.credits?.crew?.find((c: any) => c.job === "Director")?.name ?? null;
  return {
    row: {
      id: d.id,
      imdb_id: d.imdb_id ?? d.external_ids?.imdb_id ?? null,
      title: d.title,
      original_title: d.original_title ?? null,
      tagline: d.tagline || null,
      overview: d.overview || null,
      poster_path: d.poster_path,
      backdrop_path: d.backdrop_path,
      logo_path: pickLogo(d.images),
      release_date: dateOrNull(d.release_date),
      runtime: d.runtime || null,
      vote_average: Math.round((d.vote_average ?? 0) * 10) / 10,
      vote_count: d.vote_count ?? 0,
      popularity: d.popularity ?? 0,
      original_language: d.original_language ?? null,
      spoken_languages: (d.spoken_languages ?? []).map((l: any) => l.iso_639_1),
      status: d.status ?? null,
      adult: !!d.adult,
      trailer_key: pickTrailer(d.videos),
      director,
      synced_at: new Date().toISOString(),
    },
    genreIds: (d.genres ?? []).map((g: any) => g.id as number),
    genres: (d.genres ?? []) as { id: number; name: string }[],
    credits: mapCredits(d.credits),
  };
}

export function mapTv(d: any) {
  return {
    row: {
      id: d.id,
      imdb_id: d.external_ids?.imdb_id ?? null,
      name: d.name,
      original_name: d.original_name ?? null,
      tagline: d.tagline || null,
      overview: d.overview || null,
      poster_path: d.poster_path,
      backdrop_path: d.backdrop_path,
      logo_path: pickLogo(d.images),
      first_air_date: dateOrNull(d.first_air_date),
      last_air_date: dateOrNull(d.last_air_date),
      vote_average: Math.round((d.vote_average ?? 0) * 10) / 10,
      vote_count: d.vote_count ?? 0,
      popularity: d.popularity ?? 0,
      original_language: d.original_language ?? null,
      status: d.status ?? null,
      number_of_seasons: d.number_of_seasons ?? 0,
      number_of_episodes: d.number_of_episodes ?? 0,
      episode_run_time: d.episode_run_time?.[0] ?? null,
      trailer_key: pickTrailer(d.videos),
      creators: (d.created_by ?? []).map((c: any) => c.name),
      networks: (d.networks ?? []).map((n: any) => n.name),
      adult: !!d.adult,
      synced_at: new Date().toISOString(),
    },
    genreIds: (d.genres ?? []).map((g: any) => g.id as number),
    genres: (d.genres ?? []) as { id: number; name: string }[],
    seasons: (d.seasons ?? []).map((s: any) => ({
      show_id: d.id,
      tmdb_id: s.id,
      season_number: s.season_number,
      name: s.name ?? null,
      overview: s.overview || null,
      poster_path: s.poster_path ?? null,
      air_date: dateOrNull(s.air_date),
      episode_count: s.episode_count ?? 0,
      vote_average: s.vote_average ?? 0,
    })),
    credits: mapCredits(d.credits),
  };
}

export function mapCredits(credits: any) {
  const cast = (credits?.cast ?? []).slice(0, 20).map((c: any, i: number) => ({
    person: { id: c.id, name: c.name, profile_path: c.profile_path ?? null, known_for_department: c.known_for_department ?? null, popularity: c.popularity ?? 0 },
    kind: "cast" as const,
    character: c.character || null,
    job: "",
    sort_order: i,
  }));
  const crew = (credits?.crew ?? [])
    .filter((c: any) => ["Director", "Creator", "Writer", "Screenplay"].includes(c.job))
    .slice(0, 8)
    .map((c: any, i: number) => ({
      person: { id: c.id, name: c.name, profile_path: c.profile_path ?? null, known_for_department: c.known_for_department ?? null, popularity: c.popularity ?? 0 },
      kind: "crew" as const,
      character: null,
      job: c.job as string,
      sort_order: i,
    }));
  return [...cast, ...crew];
}

export function mapEpisodes(showId: number, season: any) {
  return (season.episodes ?? []).map((e: any) => ({
    show_id: showId,
    tmdb_id: e.id,
    season_number: e.season_number,
    episode_number: e.episode_number,
    name: e.name ?? null,
    overview: e.overview || null,
    still_path: e.still_path ?? null,
    air_date: dateOrNull(e.air_date),
    runtime: e.runtime ?? null,
    vote_average: Math.round((e.vote_average ?? 0) * 10) / 10,
    synced_at: new Date().toISOString(),
  }));
}
