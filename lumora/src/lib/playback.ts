import { hasSupabase } from "@/lib/env";
import { createPublicClient } from "@/lib/supabase/public";
import type { MediaType, PlaybackSource } from "@/lib/types";

/**
 * Provider-independent playback resolution.
 *  1. Explicit rows in video_sources (HLS / MP4 / embed you are licensed to distribute), best first.
 *  2. Providers with a url_template (e.g. a licensed partner that accepts TMDB ids) → generated embed sources.
 * Nothing here scrapes third-party sites; every source is something an admin added on purpose.
 */
export function buildTemplateUrl(tpl: string, vars: { tmdb_id?: number; anilist_id?: number; season?: number; episode?: number }): string | null {
  const url = tpl
    .replaceAll("{tmdb_id}", String(vars.tmdb_id ?? ""))
    .replaceAll("{anilist_id}", String(vars.anilist_id ?? ""))
    .replaceAll("{season}", String(vars.season ?? 1))
    .replaceAll("{episode}", String(vars.episode ?? 1));
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function getSources(type: MediaType, id: number, season = 0, episode = 0): Promise<PlaybackSource[]> {
  if (!hasSupabase()) return [];
  const db = createPublicClient();
  const [src, prov] = await Promise.all([
    db.from("video_sources").select("*, providers(name,enabled), subtitles(language,label,url,is_default)").eq("media_type", type).eq("media_id", id).eq("season", season).eq("episode", episode).eq("active", true).neq("status", "broken").order("priority"),
    db.from("providers").select("*").eq("enabled", true).not("url_template", "is", null).contains("media_types", [type]).order("priority"),
  ]);
  const out: PlaybackSource[] = [];
  for (const s of (src.data ?? []) as any[]) {
    if (s.providers && s.providers.enabled === false) continue;
    out.push({
      id: s.id, label: s.label ?? s.providers?.name ?? "Source", kind: s.kind, url: s.url, quality: s.quality, provider: s.providers?.name ?? null, licenseNote: s.license_note,
      subtitles: (s.subtitles ?? []).map((t: any) => ({ language: t.language, label: t.label, url: t.url, isDefault: t.is_default })),
    });
  }
  for (const p of (prov.data ?? []) as any[]) {
    const url = buildTemplateUrl(p.url_template, { tmdb_id: type === "anime" ? undefined : id, anilist_id: type === "anime" ? id : undefined, season: season || 1, episode: episode || 1 });
    if (url) out.push({ id: `tpl-${p.id}`, label: p.name, kind: p.kind, url, quality: null, provider: p.name, licenseNote: p.license_note, subtitles: [] });
  }
  return out;
}

export async function hasPlayback(type: MediaType, id: number): Promise<boolean> {
  if (!hasSupabase()) return false;
  const db = createPublicClient();
  const { count } = await db.from("video_sources").select("id", { count: "exact", head: true }).eq("media_type", type).eq("media_id", id).eq("active", true).neq("status", "broken");
  if ((count ?? 0) > 0) return true;
  const { count: pc } = await db.from("providers").select("id", { count: "exact", head: true }).eq("enabled", true).not("url_template", "is", null).contains("media_types", [type]);
  return (pc ?? 0) > 0;
}
