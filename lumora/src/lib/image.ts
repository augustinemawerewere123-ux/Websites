const TMDB_IMG = process.env.NEXT_PUBLIC_TMDB_IMAGE_BASE ?? "https://image.tmdb.org/t/p";

export type PosterSize = "w185" | "w342" | "w500" | "w780" | "original";
export type BackdropSize = "w780" | "w1280" | "original";

/** Accepts a TMDB path (/x.jpg) or an absolute URL (AniList) and returns a usable URL or null. */
export function img(path: string | null | undefined, size: PosterSize | BackdropSize | "w92" | "w154" | "w300" | "h632" = "w500"): string | null {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  return `${TMDB_IMG}/${size}${path}`;
}

export const youtubeThumb = (key: string) => `https://img.youtube.com/vi/${key}/hqdefault.jpg`;
export const year = (d: string | null | undefined) => (d ? Number(d.slice(0, 4)) || null : null);
export const stripHtml = (s: string | null | undefined) => (s ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").trim();
export const fmtRuntime = (min: number | null | undefined) => {
  if (!min) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
};
