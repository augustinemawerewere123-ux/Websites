import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Player from "@/components/Player";
import { getUser } from "@/lib/auth";
import { getAnime, getEpisodes, getMovie, getTv } from "@/lib/catalog";
import { img } from "@/lib/image";
import { getSources } from "@/lib/playback";
import { createClient } from "@/lib/supabase/server";
import type { MediaType } from "@/lib/types";

type Props = { params: Promise<{ type: string; rest: string[] }> };
export const metadata: Metadata = { title: "Watch", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function WatchPage({ params }: Props) {
  const { type, rest } = await params;
  if (!["movie", "tv", "anime"].includes(type)) notFound();
  const kind = type as MediaType;
  const nums = rest.map(Number);
  const id = nums[0];
  const season = kind === "tv" ? (nums[1] ?? 0) : 0;
  const episode = kind === "tv" ? (nums[2] ?? 0) : kind === "anime" ? (nums[1] ?? 0) : 0;
  if (!Number.isInteger(id) || id <= 0 || rest.length > 3 || (kind === "movie" && rest.length > 1) || rest.some((n) => !/^\d+$/.test(n))) notFound();
  if (kind === "tv" && (!season || !episode)) notFound();

  let title = "", subtitle: string | undefined, poster: string | null = null, back = `/${kind}/${id}`, next: string | undefined, posterPath: string | null = null;
  if (kind === "movie") {
    const m = await getMovie(id); if (!m) notFound();
    title = m.title; poster = img(m.backdrop, "w1280"); posterPath = m.poster;
  } else if (kind === "tv") {
    const t = await getTv(id); if (!t) notFound();
    const eps = await getEpisodes(id, season);
    const e = eps.find((x) => x.episode === episode); if (!e) notFound();
    title = t.name; subtitle = `S${season} · E${episode} — ${e.name ?? ""}`; poster = img(e.still ?? t.backdrop, "w1280"); posterPath = t.poster;
    back = `/tv/${id}/season/${season}/episode/${episode}`;
    const nx = eps.find((x) => x.episode === episode + 1);
    if (nx) next = `/watch/tv/${id}/${season}/${nx.episode}`;
    else if (t.seasons.some((s) => s.season === season + 1)) next = `/watch/tv/${id}/${season + 1}/1`;
  } else {
    const a = await getAnime(id); if (!a) notFound();
    title = a.title; poster = a.banner ?? a.cover; posterPath = a.cover; if (episode) subtitle = `Episode ${episode}`;
    if (episode && a.episodes && episode < a.episodes) next = `/watch/anime/${id}/${episode + 1}`;
  }

  const user = await getUser();
  const sources = await getSources(kind, id, season, episode);
  let startAt = 0;
  if (user) {
    const supabase = await createClient();
    const { data } = await supabase.from("watch_history").select("progress_seconds,completed").eq("user_id", user.id).eq("media_type", kind).eq("media_id", id).eq("season", season).eq("episode", episode).maybeSingle();
    if (data && !data.completed) startAt = data.progress_seconds;
  }

  return (
    <Player key={`${kind}${id}${season}${episode}`} sources={sources} title={title} subtitle={subtitle} poster={poster} backHref={back} nextHref={next} startAt={startAt} signedIn={!!user}
      media={{ type: kind, id, season, episode, posterPath }} />
  );
}
