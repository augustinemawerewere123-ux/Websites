import type { MetadataRoute } from "next";
import { topIdsForSitemap } from "@/lib/catalog";
import { siteUrl } from "@/lib/env";
export const revalidate = 86400;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const ids = await topIdsForSitemap(1000).catch(() => ({ movies: [], tv: [], anime: [] }));
  return [
    { url: siteUrl, changeFrequency: "daily", priority: 1 },
    ...ids.movies.map((id) => ({ url: `${siteUrl}/movie/${id}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...ids.tv.map((id) => ({ url: `${siteUrl}/tv/${id}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...ids.anime.map((id) => ({ url: `${siteUrl}/anime/${id}`, changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}
