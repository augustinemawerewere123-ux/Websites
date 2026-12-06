import { describe, expect, it } from "vitest";
import { chunk, isSafePublicUrl, pmap, slugify } from "@/lib/sync/util";
import { buildTemplateUrl } from "@/lib/playback";
import { fmtRuntime, img, stripHtml, year } from "@/lib/image";
import { cache } from "./cache-helper";

describe("isSafePublicUrl (SSRF guard)", () => {
  it.each(["https://cdn.example.com/a.m3u8", "http://example.org/x.mp4"])("allows %s", (u) => expect(isSafePublicUrl(u)).toBe(true));
  it.each(["http://localhost/x", "http://127.0.0.1/x", "http://10.0.0.5/x", "http://192.168.1.1/x", "http://172.20.1.1/x", "http://169.254.169.254/latest", "file:///etc/passwd", "ftp://a.com/x", "not a url", "http://[::1]/x", "http://db.internal/x"])("blocks %s", (u) => expect(isSafePublicUrl(u)).toBe(false));
});

describe("helpers", () => {
  it("slugify", () => { expect(slugify("Sci-Fi & Fantasy")).toBe("sci-fi-and-fantasy"); expect(slugify("  Action  ")).toBe("action"); });
  it("chunk", () => { expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]); });
  it("pmap limits concurrency and keeps order/errors", async () => {
    let active = 0, peak = 0;
    const out = await pmap([1, 2, 3, 4, 5, 6], 2, async (n) => { active++; peak = Math.max(peak, active); await new Promise((r) => setTimeout(r, 5)); active--; if (n === 3) throw new Error("boom"); return n * 2; });
    expect(peak).toBeLessThanOrEqual(2);
    expect(out.map((o) => (o.status === "fulfilled" ? o.value : "err"))).toEqual([2, 4, "err", 8, 10, 12]);
  });
  it("img / year / runtime / stripHtml", () => {
    expect(img("/a.jpg", "w342")).toBe("https://image.tmdb.org/t/p/w342/a.jpg");
    expect(img("https://s4.anilist.co/x.png")).toBe("https://s4.anilist.co/x.png");
    expect(img(null)).toBeNull();
    expect(year("1999-03-31")).toBe(1999); expect(year(null)).toBeNull();
    expect(fmtRuntime(136)).toBe("2h 16m"); expect(fmtRuntime(45)).toBe("45m"); expect(fmtRuntime(0)).toBeNull();
    expect(stripHtml("a<br>b <i>c</i>")).toBe("a\nb c");
  });
});

describe("buildTemplateUrl", () => {
  it("fills variables", () => expect(buildTemplateUrl("https://p.example/{tmdb_id}/{season}/{episode}", { tmdb_id: 550, season: 2, episode: 3 })).toBe("https://p.example/550/2/3"));
  it("rejects non-https results", () => expect(buildTemplateUrl("http://p.example/{tmdb_id}", { tmdb_id: 1 })).toBeNull());
  it("rejects javascript: urls", () => expect(buildTemplateUrl("javascript:alert({tmdb_id})", { tmdb_id: 1 })).toBeNull());
});

describe("cache", () => {
  it("de-duplicates concurrent loads and caches", async () => {
    let calls = 0;
    const load = async () => { calls++; await new Promise((r) => setTimeout(r, 10)); return { v: 1 }; };
    const [a, b] = await Promise.all([cache("k1", load), cache("k1", load)]);
    expect(a).toEqual(b); expect(calls).toBe(1);
    await cache("k1", load); expect(calls).toBe(1);
  });
});
