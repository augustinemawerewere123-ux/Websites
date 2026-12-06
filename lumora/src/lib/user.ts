import { createClient } from "@/lib/supabase/server";
import type { Card, MediaType } from "@/lib/types";

export interface UserEntry { type: MediaType; id: number; title: string; poster: string | null; season?: number; episode?: number; progress?: number; duration?: number; completed?: boolean; updatedAt?: string }

const entry = (r: any): UserEntry => ({ type: r.media_type, id: r.media_id, title: r.title, poster: r.poster });

export async function getLibrary(table: "watchlists" | "favourites", userId: string): Promise<UserEntry[]> {
  const supabase = await createClient();
  const { data } = await supabase.from(table).select("*").eq("user_id", userId).order("created_at", { ascending: false });
  return (data ?? []).map(entry);
}

export async function getHistory(userId: string, limit = 60): Promise<UserEntry[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("watch_history").select("*").eq("user_id", userId).order("updated_at", { ascending: false }).limit(limit);
  return (data ?? []).map((r: any) => ({ ...entry(r), season: r.season, episode: r.episode, progress: r.progress_seconds, duration: r.duration_seconds, completed: r.completed, updatedAt: r.updated_at }));
}

export async function getContinueWatching(userId: string): Promise<UserEntry[]> {
  const rows = await getHistory(userId, 30);
  const seen = new Set<string>();
  return rows.filter((r) => {
    if (r.completed || (r.progress ?? 0) < 20) return false;
    const k = `${r.type}${r.id}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 15);
}

export async function getRecommendations(): Promise<Card[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_recommendations", { lim: 20 });
  if (error || !data?.length) return [];
  const ids = data.map((r: any) => r.media_id);
  const { data: rows } = await supabase.from("movies").select("id,title,poster_path,backdrop_path,release_date,vote_average").in("id", ids);
  const byId = new Map((rows ?? []).map((r: any) => [r.id, r]));
  return ids.map((id: number) => byId.get(id)).filter(Boolean).map((r: any): Card => ({ type: "movie", id: r.id, title: r.title, poster: r.poster_path, backdrop: r.backdrop_path, year: r.release_date ? Number(r.release_date.slice(0, 4)) : null, rating: Number(r.vote_average) }));
}

export async function getTitleState(userId: string, type: MediaType, id: number) {
  const supabase = await createClient();
  const [w, f, r, h] = await Promise.all([
    supabase.from("watchlists").select("media_id").eq("user_id", userId).eq("media_type", type).eq("media_id", id).maybeSingle(),
    supabase.from("favourites").select("media_id").eq("user_id", userId).eq("media_type", type).eq("media_id", id).maybeSingle(),
    supabase.from("ratings").select("score").eq("user_id", userId).eq("media_type", type).eq("media_id", id).maybeSingle(),
    supabase.from("watch_history").select("season,episode,progress_seconds,duration_seconds,completed").eq("user_id", userId).eq("media_type", type).eq("media_id", id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return { watchlist: !!w.data, favourite: !!f.data, rating: (r.data?.score as number | undefined) ?? 0, resume: h.data ? { season: h.data.season as number, episode: h.data.episode as number, progress: h.data.progress_seconds as number, completed: h.data.completed as boolean } : null };
}
