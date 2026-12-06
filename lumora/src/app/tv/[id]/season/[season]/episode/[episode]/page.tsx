import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProviderList from "@/components/Providers";
import { getUser } from "@/lib/auth";
import { getEpisodes, getTv } from "@/lib/catalog";
import { img } from "@/lib/image";
import { getSources } from "@/lib/playback";

type Props = { params: Promise<{ id: string; season: string; episode: string }> };
const nums = async (p: Props["params"]) => { const r = await p; return { id: Number(r.id), season: Number(r.season), episode: Number(r.episode) }; };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, season, episode } = await nums(params);
  const t = await getTv(id);
  const e = t ? (await getEpisodes(id, season)).find((x) => x.episode === episode) : null;
  return { title: t && e ? `${t.name} S${season}E${episode} · ${e.name}` : "Episode", description: e?.overview?.slice(0, 160) };
}

export default async function EpisodePage({ params }: Props) {
  const { id, season, episode } = await nums(params);
  if (![id, season, episode].every(Number.isInteger)) notFound();
  const t = await getTv(id);
  if (!t) notFound();
  const eps = await getEpisodes(id, season);
  const e = eps.find((x) => x.episode === episode);
  if (!e) notFound();
  const [sources, user] = await Promise.all([getSources("tv", id, season, episode), getUser()]);
  void user;
  const prev = eps.find((x) => x.episode === episode - 1), next = eps.find((x) => x.episode === episode + 1);
  const still = img(e.still ?? t.backdrop, "w780");
  return (
    <div className="mx-auto max-w-5xl px-4 pt-24 sm:px-8">
      <Link href={`/tv/${id}/season/${season}`} className="text-sm text-muted hover:text-white">← {t.name} · Season {season}</Link>
      <div className="relative mt-4 aspect-video overflow-hidden rounded-2xl bg-card ring-1 ring-white/10">
        {still && <Image src={still} alt="" fill priority sizes="(max-width:1024px) 100vw, 1024px" className="object-cover" />}
        <div className="absolute inset-0 grid place-items-center bg-black/30">
          {sources.length ? <Link href={`/watch/tv/${id}/${season}/${episode}`} className="btn btn-primary !px-8 !py-4 text-lg">▶ Watch episode</Link> : <span className="glass rounded-xl px-5 py-3 text-sm text-gray-200">No licensed source for this episode yet</span>}
        </div>
      </div>
      <h1 className="mt-6 font-display text-3xl font-bold">S{season}·E{episode} — {e.name}</h1>
      <p className="mt-1 text-sm text-muted">{[e.airDate, e.runtime ? `${e.runtime} min` : null, e.rating ? `★ ${e.rating.toFixed(1)}` : null].filter(Boolean).join(" · ")}</p>
      <p className="mt-4 max-w-3xl leading-relaxed text-gray-200">{e.overview || "No synopsis available."}</p>
      <div className="mt-6 flex gap-3">
        {prev && <Link className="btn btn-ghost" href={`/tv/${id}/season/${season}/episode/${prev.episode}`}>← Previous</Link>}
        {next && <Link className="btn btn-ghost" href={`/tv/${id}/season/${season}/episode/${next.episode}`}>Next →</Link>}
      </div>
      <div className="-mx-4 sm:-mx-8"><ProviderList sources={sources} /></div>
    </div>
  );
}
