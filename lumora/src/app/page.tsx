import Link from "next/link";
import { Suspense } from "react";
import EmptyState from "@/components/EmptyState";
import Hero from "@/components/Hero";
import PosterCard from "@/components/PosterCard";
import Carousel from "@/components/Carousel";
import Row, { RowSkeleton, Top10 } from "@/components/Row";
import { getHome } from "@/lib/catalog";
import { getUser } from "@/lib/auth";
import { getContinueWatching, getRecommendations } from "@/lib/user";
import { hasSupabase, hasTmdb } from "@/lib/env";

export const revalidate = 300;

async function Personal() {
  const user = await getUser();
  if (!user) return null;
  const [cont, recs] = await Promise.all([getContinueWatching(user.id), getRecommendations()]);
  return (
    <>
      {cont.length > 0 && (
        <section className="mt-10" aria-labelledby="cw">
          <div className="px-4 sm:px-8 mb-3 flex justify-between"><h2 id="cw" className="font-display text-xl sm:text-2xl font-semibold">Continue watching</h2><Link href="/history" className="text-sm text-muted hover:text-white">History →</Link></div>
          <Carousel label="Continue watching">
            {cont.map((c) => {
              const href = c.type === "movie" ? `/watch/movie/${c.id}` : c.type === "tv" ? `/watch/tv/${c.id}/${c.season || 1}/${c.episode || 1}` : `/anime/${c.id}`;
              return <div role="listitem" key={`${c.type}${c.id}${c.season}${c.episode}`} className="contents"><PosterCard item={{ ...c, rating: 0 }} href={href} progress={c.duration ? ((c.progress ?? 0) / c.duration) * 100 : 0} /></div>;
            })}
          </Carousel>
        </section>
      )}
      <Row title="Recommended for you" items={recs} id="recs" />
    </>
  );
}

export default async function Home() {
  const home = await getHome();
  const empty = !home.trending.length && !home.popular.length;

  if (empty) {
    return (
      <div className="pt-28">
        <EmptyState
          title={!hasSupabase() || !hasTmdb() ? "Finish setup to load the catalogue" : "The catalogue is empty — run your first sync"}
          body={!hasSupabase() || !hasTmdb() ? "Add your Supabase and TMDB credentials to .env.local (see .env.example), then restart the server." : "Sign in as an admin, open Admin → Sync and press “Run all jobs”, or call /api/cron/tick. Titles will appear here automatically afterwards."}
          cta={{ href: "/admin/sync", label: "Open admin sync" }}
        />
      </div>
    );
  }

  return (
    <>
      <Hero items={home.hero} />
      <div className="-mt-12 relative z-10 pb-4">
        <Suspense fallback={<RowSkeleton />}><Personal /></Suspense>
        <Top10 items={home.top10} />
        <Row title="Trending now" items={home.trending} href="/browse/trending_movies" />
        <Row title="Latest releases" items={home.latest} href="/browse/now_playing" />
        <Row title="Popular movies" items={home.popular} href="/browse/popular_movies" />
        <section className="mt-10 px-4 sm:px-8" aria-labelledby="genres">
          <h2 id="genres" className="font-display text-xl sm:text-2xl font-semibold mb-3">Browse by genre</h2>
          <div className="flex flex-wrap gap-2">
            {home.genres.filter((g) => g.id < 10000 || [10759, 10765].includes(g.id)).map((g) => (
              <Link key={g.id} href={`/search?genre=${g.id}&kinds=movie`} className="rounded-full border border-line bg-white/5 px-4 py-2 text-sm hover:border-accent hover:bg-accent/10 transition">{g.name}</Link>
            ))}
          </div>
        </section>
        <Row title="Upcoming" items={home.upcoming} href="/browse/upcoming_movies" />
        <Row title="Top rated" items={home.topRated} href="/browse/top_rated_movies" />
        <Row title="Popular TV series" items={home.popularTv} href="/browse/popular_tv" />
        <Row title="Recently added" items={home.recent} />
        <Row title="Anime" items={home.anime} href="/browse/anime_trending" />
        {home.byGenre.map((b) => <Row key={b.genre.id} title={b.genre.name} items={b.items} href={`/search?genre=${b.genre.id}&kinds=movie`} />)}
      </div>
    </>
  );
}
