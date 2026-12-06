import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CastRow from "@/components/CastRow";
import LibraryButtons from "@/components/LibraryButtons";
import ProviderList from "@/components/Providers";
import Row from "@/components/Row";
import Trailer from "@/components/Trailer";
import TitleHero from "@/components/TitleHero";
import { getUser } from "@/lib/auth";
import { getMovie } from "@/lib/catalog";
import { siteUrl } from "@/lib/env";
import { fmtRuntime, img, year } from "@/lib/image";
import { getSources } from "@/lib/playback";
import { getTitleState } from "@/lib/user";

type Props = { params: Promise<{ id: string }> };
const idOf = async (p: Props["params"]) => { const n = Number((await p).id); return Number.isInteger(n) && n > 0 ? n : null; };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = await idOf(params);
  const m = id ? await getMovie(id) : null;
  if (!m) return { title: "Movie not found" };
  const y = year(m.releaseDate);
  return {
    title: `${m.title}${y ? ` (${y})` : ""}`, description: m.overview?.slice(0, 160) ?? undefined, alternates: { canonical: `/movie/${m.id}` },
    openGraph: { type: "video.movie", title: m.title, description: m.overview?.slice(0, 200) ?? undefined, images: img(m.backdrop ?? m.poster, "w780") ? [img(m.backdrop ?? m.poster, "w780")!] : [] },
  };
}

export default async function MoviePage({ params }: Props) {
  const id = await idOf(params);
  if (!id) notFound();
  const m = await getMovie(id);
  if (!m) notFound();
  const [user, sources] = await Promise.all([getUser(), getSources("movie", id)]);
  const state = user ? await getTitleState(user.id, "movie", id) : { watchlist: false, favourite: false, rating: 0, resume: null };
  const canWatch = sources.length > 0;
  const jsonLd = { "@context": "https://schema.org", "@type": "Movie", name: m.title, description: m.overview, datePublished: m.releaseDate, image: img(m.poster, "w500"), url: `${siteUrl}/movie/${m.id}`, director: m.director ? { "@type": "Person", name: m.director } : undefined, aggregateRating: m.votes ? { "@type": "AggregateRating", ratingValue: m.rating, bestRating: 10, ratingCount: m.votes } : undefined, genre: m.genres.map((g) => g.name) };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <TitleHero
        title={m.title} tagline={m.tagline} backdrop={m.backdrop} poster={m.poster} rating={m.rating} genres={m.genres} overview={m.overview}
        meta={[year(m.releaseDate)?.toString(), fmtRuntime(m.runtime), m.language?.toUpperCase(), m.status, m.director && `Directed by ${m.director}`]}
        actions={<>
          {canWatch ? <Link href={`/watch/movie/${id}`} className="btn btn-primary">▶ {state.resume && !state.resume.completed && state.resume.progress > 20 ? "Resume" : "Watch now"}</Link> : <button className="btn btn-primary" disabled title="No licensed source yet">▶ Not available to stream</button>}
          {m.trailerKey && <Trailer youtubeKey={m.trailerKey} title={m.title} />}
          <LibraryButtons type="movie" id={id} title={m.title} poster={m.poster} signedIn={!!user} initial={state} />
        </>}
      />
      <ProviderList sources={sources} />
      <div className="mx-auto max-w-7xl"><CastRow cast={m.cast} /><Row title="More like this" items={m.similar} id="similar" /></div>
    </>
  );
}
