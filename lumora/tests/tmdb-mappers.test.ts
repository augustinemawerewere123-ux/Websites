import { describe, expect, it } from "vitest";
import { mapEpisodes, mapMovie, mapTv } from "@/lib/tmdb";
import { mapAnime } from "@/lib/anilist";

const movieRaw = {
  id: 603, imdb_id: "tt0133093", title: "The Matrix", original_title: "The Matrix", overview: "x", tagline: "", poster_path: "/p.jpg", backdrop_path: "/b.jpg",
  release_date: "1999-03-30", runtime: 136, vote_average: 8.2345, vote_count: 25000, popularity: 99.5, original_language: "en", genres: [{ id: 28, name: "Action" }, { id: 878, name: "Science Fiction" }],
  spoken_languages: [{ iso_639_1: "en" }], videos: { results: [{ site: "YouTube", type: "Teaser", key: "t1" }, { site: "YouTube", type: "Trailer", official: true, key: "tr" }, { site: "Vimeo", type: "Trailer", key: "v" }] },
  credits: { cast: [{ id: 6384, name: "Keanu Reeves", character: "Neo", profile_path: "/k.jpg" }], crew: [{ id: 9340, name: "Lana Wachowski", job: "Director" }, { id: 1, name: "Sound guy", job: "Sound" }] },
  images: { logos: [{ iso_639_1: "fr", file_path: "/fr.png" }, { iso_639_1: "en", file_path: "/en.png" }] },
};

describe("TMDB mappers", () => {
  it("maps movies: trailer, director, logo, rounding, genres", () => {
    const m = mapMovie(movieRaw);
    expect(m.row).toMatchObject({ id: 603, title: "The Matrix", director: "Lana Wachowski", trailer_key: "tr", logo_path: "/en.png", vote_average: 8.2, tagline: null, runtime: 136 });
    expect(m.genreIds).toEqual([28, 878]);
    expect(m.credits.map((c) => c.kind)).toEqual(["cast", "crew"]);
    expect(m.credits.some((c) => c.person.name === "Sound guy")).toBe(false);
  });
  it("rejects malformed dates instead of failing the insert", () => expect(mapMovie({ ...movieRaw, release_date: "" }).row.release_date).toBeNull());
  it("maps tv shows with seasons", () => {
    const t = mapTv({ id: 1, name: "Show", first_air_date: "2020-01-01", vote_average: 7, genres: [], created_by: [{ name: "A" }], networks: [{ name: "HBO" }], episode_run_time: [45], seasons: [{ id: 9, season_number: 1, name: "S1", episode_count: 8, air_date: "2020-01-01", poster_path: null }] });
    expect(t.row).toMatchObject({ name: "Show", creators: ["A"], networks: ["HBO"], episode_run_time: 45 });
    expect(t.seasons[0]).toMatchObject({ show_id: 1, season_number: 1, episode_count: 8 });
  });
  it("maps episodes", () => {
    const e = mapEpisodes(5, { episodes: [{ id: 1, season_number: 2, episode_number: 3, name: "Ep", still_path: "/s.jpg", air_date: "2021-02-03", runtime: 44, vote_average: 7.77 }] });
    expect(e[0]).toMatchObject({ show_id: 5, season_number: 2, episode_number: 3, vote_average: 7.8 });
  });
  it("maps anime", () => {
    const a = mapAnime({ id: 21, idMal: 21, title: { romaji: "One Piece", english: "One Piece", native: "ONE PIECE" }, coverImage: { extraLarge: "https://s4.anilist.co/c.jpg" }, startDate: { year: 1999, month: 10, day: 20 }, averageScore: 88, genres: ["Action"], studios: { nodes: [{ name: "Toei" }] }, nextAiringEpisode: { episode: 1100, airingAt: 1_700_000_000 }, trailer: { id: "abc", site: "youtube" } });
    expect(a).toMatchObject({ id: 21, start_date: "1999-10-20", average_score: 88, studios: ["Toei"], next_airing_episode: 1100 });
    expect(a.next_airing_at).toBe(new Date(1_700_000_000_000).toISOString());
  });
});
