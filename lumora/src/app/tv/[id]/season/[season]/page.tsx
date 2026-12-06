import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getEpisodes, getTv } from "@/lib/catalog";
import { img } from "@/lib/image";

type Props = { params: Promise<{ id: string; season: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, season } = await params;
  const t = await getTv(Number(id));
  return { title: t ? `${t.name} · Season ${season}` : "Season" };
}

export default async function SeasonPage({ params }: Props) {
  const { id: rawId, season: rawSeason } = await params;
  const id = Number(rawId), season = Number(rawSeason);
  if (!Number.isInteger(id) || !Number.isInteger(season) || season < 0) notFound();
  const t = await getTv(id);
  if (!t) notFound();
  const eps = await getEpisodes(id, season);
  const meta = t.seasons.find((s) => s.season === season);
  return (
    <div className="mx-auto max-w-5xl px-4 pt-24 sm:px-8">
      <Link href={`/tv/${id}`} className="text-sm text-muted hover:text-white">← {t.name}</Link>
      <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">{meta?.name ?? `Season ${season}`}</h1>
      {meta?.overview && <p className="mt-3 max-w-3xl text-gray-300">{meta.overview}</p>}
      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Seasons">
        {t.seasons.filter((s) => s.season > 0).map((s) => <Link key={s.season} href={`/tv/${id}/season/${s.season}`} aria-current={s.season === season} className={`rounded-full border px-4 py-1.5 text-sm ${s.season === season ? "border-accent bg-accent/15 text-white" : "border-line text-gray-300 hover:border-white/30"}`}>S{s.season}</Link>)}
      </nav>
      {!eps.length ? <p className="mt-10 text-muted">Episode information isn&apos;t available yet.</p> : (
        <ol className="mt-8 grid gap-3">
          {eps.map((e) => (
            <li key={e.episode}>
              <Link href={`/tv/${id}/season/${season}/episode/${e.episode}`} className="group flex gap-4 rounded-2xl border border-line bg-surface/60 p-3 transition hover:border-accent/50 hover:bg-surface">
                <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-lg bg-card sm:w-52">
                  {img(e.still, "w300") ? <Image src={img(e.still, "w300")!} alt="" fill sizes="208px" className="object-cover" /> : <div className="grid h-full place-items-center text-2xl text-muted">{e.episode}</div>}
                </div>
                <div className="min-w-0 py-1">
                  <p className="font-semibold"><span className="text-muted">{e.episode}.</span> {e.name}</p>
                  <p className="mt-0.5 text-xs text-muted">{[e.airDate, e.runtime ? `${e.runtime}m` : null, e.rating ? `★ ${e.rating.toFixed(1)}` : null].filter(Boolean).join(" · ")}</p>
                  <p className="mt-2 line-clamp-2 text-sm text-gray-300">{e.overview}</p>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
