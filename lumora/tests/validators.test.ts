import { describe, expect, it } from "vitest";
import { libraryBody, progressBody, providerBody, searchQuery, sourceBody, parseKinds } from "@/lib/validators";

describe("validators", () => {
  it("search query coerces and bounds", () => {
    expect(searchQuery.parse({ q: " matrix ", page: "2", rating: "7" })).toMatchObject({ q: "matrix", page: 2, rating: 7 });
    expect(searchQuery.safeParse({ page: "0" }).success).toBe(false);
    expect(searchQuery.safeParse({ sort: "evil; drop table" }).success).toBe(false);
    expect(searchQuery.safeParse({ yearFrom: "1500" }).success).toBe(false);
  });
  it("parseKinds drops unknown values", () => expect(parseKinds("movie,hack,anime")).toEqual(["movie", "anime"]));
  it("library body", () => {
    expect(libraryBody.safeParse({ type: "movie", id: 1, title: "x" }).success).toBe(true);
    expect(libraryBody.safeParse({ type: "game", id: 1, title: "x" }).success).toBe(false);
    expect(libraryBody.safeParse({ type: "movie", id: -1, title: "x" }).success).toBe(false);
  });
  it("progress body", () => {
    expect(progressBody.safeParse({ type: "tv", id: 1, season: 1, episode: 2, title: "t", progress: 10, duration: 100 }).success).toBe(true);
    expect(progressBody.safeParse({ type: "tv", id: 1, title: "t", progress: -5, duration: 100 }).success).toBe(false);
  });
  it("sources require a licence note and an http(s) url", () => {
    const base = { media_type: "movie", media_id: 1, kind: "hls", url: "https://a.com/x.m3u8", license_note: "Own production" };
    expect(sourceBody.safeParse(base).success).toBe(true);
    expect(sourceBody.safeParse({ ...base, license_note: "" }).success).toBe(false);
    expect(sourceBody.safeParse({ ...base, url: "javascript:alert(1)" }).success).toBe(false);
  });
  it("provider body", () => {
    expect(providerBody.safeParse({ name: "Mine", slug: "mine", kind: "embed", license_note: "Licensed" }).success).toBe(true);
    expect(providerBody.safeParse({ name: "Mine", slug: "Bad Slug", kind: "embed", license_note: "Licensed" }).success).toBe(false);
  });
});
