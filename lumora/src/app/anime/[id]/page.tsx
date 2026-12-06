import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LibraryButtons from "@/components/LibraryButtons";
import TitleHero from "@/components/TitleHero";
import Trailer from "@/components/Trailer";
import { getUser } from "@/lib/auth";
import { getAnime } from "@/lib/catalog";
import { hasPlayback } from "@/lib/playback";
import { getTitleState } from "@/lib/user";
import Link from "next/link";

type Props = { params: Promise<{ id: string }> };
const idOf = async (p: Props["params"]) => { const n = Number((await p).id); return Number.isInteger(n) && n > 0 ? n : null; };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = await idOf(params);
  const a = id ? await getAnime(id) : null;
  return a ? { title: a.title, description: a.description?.slice(0, 160), alternates: { canonical: `/anime/${a.id}` } } : { title: "Anime not found" };
}

export default async function AnimePage({ params }: Props) {
  const id = await idOf(params);
  if (!id) notFound();
  const a = await getAnime(id);
  if (!a) notFound();
  const user = await getUser();
  const canWatch = await hasPlayback("anime", id);
  const epCount = Math.min(a.episodes ?? (a.nextEpisode ? a.nextEpisode - 1 : 0), 300);
  const state = user ? await getTitleState(user.id, "anime", id) : { watchlist: false, favourite: false, rating: 0, resume: null };
  return (
    <>
      <TitleHero
        title={a.title} tagline={a.titleNative} backdrop={a.banner ?? a.cover} poster={a.cover} rating={a.score} genres={a.genres.map((name) => ({ name }))} overview={a.description}
        meta={[a.seasonYear?.toString(), a.format, a.episodes ? `${a.episodes} episodes` : null, a.duration ? `${a.duration}m / ep` : null, a.status?.replaceAll("_", " ").toLowerCase(), a.studios[0]]}
        extra={a.nextEpisode && a.nextAiringAt ? <p className="mt-4 text-sm text-accent-2">Episode {a.nextEpisode} airs {new Date(a.nextAiringAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</p> : null}
        actions={<>
          {canWatch && epCount > 0 && <Link href={`/watch/anime/${id}/1`} className="btn btn-primary">▶ Watch episode 1</Link>}
          {a.trailerKey && <Trailer youtubeKey={a.trailerKey} title={a.title} />}
          <LibraryButtons type="anime" id={id} title={a.title} poster={a.cover} signedIn={!!user} initial={state} />
        </>}
      />
      {canWatch && epCount > 0 && (
        <section className="mx-auto mt-10 max-w-7xl px-4 sm:px-8" aria-labelledby="eps">
          <h2 id="eps" className="mb-3 font-display text-xl font-semibold">Episodes</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-2">
            {Array.from({ length: epCount }, (_, i) => <Link key={i} href={`/watch/anime/${id}/${i + 1}`} className="grid h-11 place-items-center rounded-lg border border-line bg-white/5 text-sm hover:border-accent hover:bg-accent/10">{i + 1}</Link>)}
          </div>
        </section>
      )}
      <p className="mx-auto mt-8 max-w-7xl px-4 text-sm text-muted sm:px-8">Anime metadata by AniList. Playback sources are attached to anime episodes by an administrator in Admin → Playback.</p>
    </>
  );
}
