import { z } from "zod";

export const mediaType = z.enum(["movie", "tv", "anime"]);
export const libraryBody = z.object({ type: mediaType, id: z.number().int().positive(), title: z.string().min(1).max(300), poster: z.string().max(500).nullable().optional() });
export const progressBody = z.object({
  type: mediaType, id: z.number().int().positive(), season: z.number().int().min(0).max(1000).default(0), episode: z.number().int().min(0).max(100000).default(0),
  title: z.string().min(1).max(300), poster: z.string().max(500).nullable().optional(),
  progress: z.number().min(0).max(1_000_000), duration: z.number().min(0).max(1_000_000),
});
export const ratingBody = z.object({ type: mediaType, id: z.number().int().positive(), score: z.number().int().min(1).max(10) });
export const reportBody = z.object({
  sourceId: z.string().uuid().optional(), type: mediaType.optional(), id: z.number().int().positive().optional(),
  reason: z.enum(["broken", "no_audio", "wrong_title", "bad_subtitles", "other"]), message: z.string().max(1000).optional(),
});
export const searchQuery = z.object({
  q: z.string().trim().max(100).optional(), kinds: z.string().optional(), genre: z.coerce.number().int().optional(),
  yearFrom: z.coerce.number().int().min(1870).max(2100).optional(), yearTo: z.coerce.number().int().min(1870).max(2100).optional(),
  rating: z.coerce.number().min(0).max(10).optional(), lang: z.string().max(5).optional(),
  sort: z.enum(["popularity", "rating", "newest", "relevance"]).optional(), page: z.coerce.number().int().min(1).max(500).default(1),
});
export const sourceBody = z.object({
  media_type: mediaType, media_id: z.coerce.number().int().positive(), season: z.coerce.number().int().min(0).default(0), episode: z.coerce.number().int().min(0).default(0),
  kind: z.enum(["hls", "file", "embed"]), url: z.string().url().max(2000).refine((u) => u.startsWith("https://") || u.startsWith("http://"), "http(s) only"),
  label: z.string().max(100).optional(), quality: z.string().max(20).optional(), provider_id: z.string().uuid().optional().or(z.literal("")),
  license_note: z.string().min(3, "State why you are allowed to distribute this source").max(300),
});
export const providerBody = z.object({
  name: z.string().min(2).max(80), slug: z.string().regex(/^[a-z0-9-]{2,40}$/), kind: z.enum(["hls", "file", "embed"]),
  url_template: z.string().max(1000).optional(), priority: z.coerce.number().int().min(0).max(1000).default(100),
  license_note: z.string().min(3, "Document your licence/authorisation").max(300),
});
export const parseKinds = (s?: string) => (s ? s.split(",").filter((k): k is "movie" | "tv" | "anime" => ["movie", "tv", "anime"].includes(k)) : []);
