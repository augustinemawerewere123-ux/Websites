import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import CastRow from "@/components/CastRow";
import LibraryButtons from "@/components/LibraryButtons";
import Row from "@/components/Row";
import TitleHero from "@/components/TitleHero";
import Trailer from "@/components/Trailer";
import { getUser } from "@/lib/auth";
import { getTv } from "@/lib/catalog";
import { img, year } from "@/lib/image";
import { getTitleState } from "@/lib/user";

type Props = { params: Promise<{ id: string }> };
const idOf = async (p: Props["params"]) => { const n = Number((await p).id); return Number.isInteger(n) && n > 0 ? n : null; };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = await idOf(params);
  const t = id ? await getTv(id) : null;
  if (!t) return { title: "Series not found" };
  return { title: `${t.name}${year(t.firstAirDate) ? ` (${year(t.firstAirDate)})` : ""}`, description: t.overview?.slice(0, 160) ?? undefined, alternates: { canonical: `/tv/${t.id}` }, openGraph: { type: "video.tv_show", title: t.name, images: img(t.backdrop ?? t.poster, "w780") ? [img(t.backdrop ?? t.poster, "w780")!] : [] } };
}

export default async function TvPage({ params }: Props) {
  const id = await idOf(params);
  if (!id) notFound();
  const t = await getTv(id);
  if (!t) notFound();
  const user = await getUser();
  const state = user ? await getTitleState(user.id, "tv", id) : { watchlist: false, favourite: false, rating: 0, resume: null };
  const seasons = t.seasons.filter((s) => s.season > 0);
  const first = seasons[0]?.season ?? 1;

  return (
    <>
      <TitleHero
        title={t.name} tagline={t.tagline} backdrop={t.backdrop} poster={t.poster} rating={t.rating} genres={t.genres} overview={t.overview}
        meta={[year(t.firstAirDate)?.toString(), `${seasons.length} season${seasons.length === 1 ? "" : "s"}`, t.episodeRunTime ? `${t.episodeRunTime}m / ep` : null, t.status, t.networks[0], t.creators.length ? `Created by ${t.creators.join(", ")}` : null]}
        actions={<>
          <Link href={state.resume ? `/watch/tv/${id}/${state.resume.season || first}/${state.resume.episode || 1}` : `/watch/tv/${id}/${first}/1`} className="btn btn-primary">▶ {state.resume ? "Resume" : "Start watching"}</Link>
          {t.trailerKey && <Trailer youtubeKey={t.trailerKey} title={t.name} />}
          <LibraryButtons type="tv" id={id} title={t.name} poster={t.poster} signedIn={!!user} initial={state} />
        </>}
      />
      <section className="mx-auto mt-10 max-w-7xl px-4 sm:px-8" aria-labelledby="seasons">
        <h2 id="seasons" className="font-display text-xl sm:text-2xl font-semibold mb-4">Seasons</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {seasons.map((s) => (
            <Link key={s.season} href={`/tv/${id}/season/${s.season}`} className="group">
              <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-card ring-1 ring-white/5 transition group-hover:ring-2 group-hover:ring-accent">
                {img(s.poster, "w342") ? <Image src={img(s.poster, "w342")!} alt="" fill sizes="200px" className="object-cover transition group-hover:scale-105" /> : <div className="grid h-full place-items-center text-muted">S{s.season}</div>}
              </div>
              <p className="mt-2 text-sm font-medium">{s.name ?? `Season ${s.season}`}</p>
              <p className="text-xs text-muted">{s.episodeCount} episodes{s.airDate ? ` · ${year(s.airDate)}` : ""}</p>
            </Link>
          ))}
        </div>
      </section>
      <div className="mx-auto max-w-7xl"><CastRow cast={t.cast} /><Row title="More like this" items={t.similar} id="similar" /></div>
    </>
  );
}
