export type MediaType = "movie" | "tv" | "anime";

/** Lightweight card shape used by every carousel and grid. */
export interface Card {
  type: MediaType;
  id: number; // TMDB id (movie/tv) or AniList id (anime)
  title: string;
  poster: string | null; // TMDB path (/abc.jpg) or full URL for anime
  backdrop: string | null;
  year: number | null;
  rating: number; // 0-10
  overview?: string | null;
}

export interface Person {
  id: number;
  name: string;
  profile: string | null;
  character?: string | null;
  job?: string | null;
}

export interface MovieDetail {
  id: number;
  title: string;
  tagline: string | null;
  overview: string | null;
  poster: string | null;
  backdrop: string | null;
  logo: string | null;
  releaseDate: string | null;
  runtime: number | null;
  rating: number;
  votes: number;
  language: string | null;
  status: string | null;
  genres: { id: number; name: string }[];
  trailerKey: string | null;
  director: string | null;
  cast: Person[];
  similar: Card[];
}

export interface EpisodeRow {
  season: number;
  episode: number;
  name: string | null;
  overview: string | null;
  still: string | null;
  airDate: string | null;
  runtime: number | null;
  rating: number;
}

export interface SeasonRow {
  season: number;
  name: string | null;
  overview: string | null;
  poster: string | null;
  airDate: string | null;
  episodeCount: number;
}

export interface TvDetail {
  id: number;
  name: string;
  tagline: string | null;
  overview: string | null;
  poster: string | null;
  backdrop: string | null;
  logo: string | null;
  firstAirDate: string | null;
  lastAirDate: string | null;
  rating: number;
  votes: number;
  language: string | null;
  status: string | null;
  genres: { id: number; name: string }[];
  trailerKey: string | null;
  creators: string[];
  networks: string[];
  episodeRunTime: number | null;
  seasons: SeasonRow[];
  cast: Person[];
  similar: Card[];
}

export interface AnimeDetail {
  id: number;
  title: string;
  titleNative: string | null;
  description: string | null;
  cover: string | null;
  banner: string | null;
  color: string | null;
  format: string | null;
  status: string | null;
  season: string | null;
  seasonYear: number | null;
  episodes: number | null;
  duration: number | null;
  score: number; // 0-10
  genres: string[];
  studios: string[];
  trailerKey: string | null;
  nextEpisode: number | null;
  nextAiringAt: string | null;
}

export interface PlaybackSource {
  id: string;
  label: string;
  kind: "hls" | "file" | "embed";
  url: string;
  quality: string | null;
  provider: string | null;
  licenseNote: string | null;
  subtitles: { language: string; label: string; url: string; isDefault: boolean }[];
}
