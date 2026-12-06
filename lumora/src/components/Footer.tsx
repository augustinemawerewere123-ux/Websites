import Link from "next/link";
import Logo from "./Logo";

export default function Footer({ tagline }: { tagline?: string }) {
  return (
    <footer className="mt-20 border-t border-line bg-surface/60">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-10 grid gap-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 text-sm text-muted max-w-sm">{tagline ? `${tagline}. ` : ""}Playback is only offered from licensed or authorised sources.</p>
        </div>
        <nav aria-label="Browse" className="text-sm grid gap-2 content-start">
          <span className="text-muted">Browse</span>
          <Link href="/search?kinds=movie" className="hover:text-white text-gray-300">Movies</Link>
          <Link href="/search?kinds=tv" className="hover:text-white text-gray-300">TV Series</Link>
          <Link href="/search?kinds=anime" className="hover:text-white text-gray-300">Anime</Link>
          <Link href="/browse/top_rated_movies" className="hover:text-white text-gray-300">Top Rated</Link>
        </nav>
        <nav aria-label="Account" className="text-sm grid gap-2 content-start">
          <span className="text-muted">Account</span>
          <Link href="/watchlist" className="hover:text-white text-gray-300">Watchlist</Link>
          <Link href="/history" className="hover:text-white text-gray-300">History</Link>
          <Link href="/account" className="hover:text-white text-gray-300">Settings</Link>
        </nav>
      </div>
      <div className="border-t border-line px-4 sm:px-8 py-5 text-xs text-muted max-w-7xl mx-auto flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB. Anime data provided by AniList.</p>
        <p>© {new Date().getFullYear()} Lumora</p>
      </div>
    </footer>
  );
}
