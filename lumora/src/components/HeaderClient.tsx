"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Logo from "./Logo";
import SearchBox from "./SearchBox";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/search?kinds=movie", label: "Movies" },
  { href: "/search?kinds=tv", label: "TV Series" },
  { href: "/search?kinds=anime", label: "Anime" },
  { href: "/browse/upcoming_movies", label: "Upcoming" },
];

export default function HeaderClient({ user, admin }: { user: { email: string; name: string } | null; admin: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => { const f = () => setScrolled(window.scrollY > 24); f(); window.addEventListener("scroll", f, { passive: true }); return () => window.removeEventListener("scroll", f); }, []);
  useEffect(() => setOpen(false), [path]);
  if (path.startsWith("/watch/")) return null;

  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${scrolled || open ? "bg-ink/85 backdrop-blur-xl border-b border-line" : "bg-gradient-to-b from-black/70 to-transparent"}`}>
      <div className="mx-auto max-w-[1600px] flex items-center gap-4 px-4 sm:px-8 h-16">
        <Logo />
        <nav className="hidden lg:flex items-center gap-1 ml-6" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`px-3 py-2 rounded-lg text-sm transition-colors ${path === n.href.split("?")[0] && n.href === "/" ? "text-white" : "text-gray-300 hover:text-white hover:bg-white/5"}`}>{n.label}</Link>
          ))}
        </nav>
        <div className="flex-1" />
        <SearchBox />
        {user ? (
          <div className="relative hidden sm:block group">
            <button className="flex items-center gap-2 rounded-full bg-white/10 pl-1 pr-3 py-1 text-sm hover:bg-white/15" aria-haspopup="menu">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-accent-2 to-accent text-xs font-bold text-black">{user.name[0]?.toUpperCase()}</span>
              <span className="max-w-24 truncate">{user.name}</span>
            </button>
            <div className="invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 transition absolute right-0 top-full pt-2 w-52" role="menu">
              <div className="glass rounded-xl p-1.5 text-sm shadow-2xl">
                <Link role="menuitem" className="block rounded-lg px-3 py-2 hover:bg-white/10" href="/watchlist">Watchlist</Link>
                <Link role="menuitem" className="block rounded-lg px-3 py-2 hover:bg-white/10" href="/favourites">Favourites</Link>
                <Link role="menuitem" className="block rounded-lg px-3 py-2 hover:bg-white/10" href="/history">History</Link>
                <Link role="menuitem" className="block rounded-lg px-3 py-2 hover:bg-white/10" href="/account">Profile &amp; settings</Link>
                {admin && <Link role="menuitem" className="block rounded-lg px-3 py-2 text-accent-2 hover:bg-white/10" href="/admin">Admin dashboard</Link>}
                <form action="/auth/signout" method="post"><button className="w-full text-left rounded-lg px-3 py-2 hover:bg-white/10" role="menuitem">Sign out</button></form>
              </div>
            </div>
          </div>
        ) : (
          <div className="hidden sm:flex items-center gap-2">
            <Link href="/login" className="btn btn-ghost !py-2">Sign in</Link>
            <Link href="/register" className="btn btn-primary !py-2">Join</Link>
          </div>
        )}
        <button className="lg:hidden grid h-10 w-10 place-items-center rounded-lg hover:bg-white/10" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} /></svg>
        </button>
      </div>
      {open && (
        <nav className="lg:hidden px-4 pb-4 grid gap-1 animate-fade-up" aria-label="Mobile">
          {NAV.map((n) => <Link key={n.href} href={n.href} className="rounded-lg px-3 py-3 hover:bg-white/10">{n.label}</Link>)}
          <hr className="border-line my-1" />
          {user ? (<>
            <Link href="/watchlist" className="rounded-lg px-3 py-3 hover:bg-white/10">Watchlist</Link>
            <Link href="/history" className="rounded-lg px-3 py-3 hover:bg-white/10">History</Link>
            <Link href="/account" className="rounded-lg px-3 py-3 hover:bg-white/10">Profile &amp; settings</Link>
            {admin && <Link href="/admin" className="rounded-lg px-3 py-3 text-accent-2">Admin dashboard</Link>}
            <form action="/auth/signout" method="post"><button className="w-full text-left rounded-lg px-3 py-3 hover:bg-white/10">Sign out</button></form>
          </>) : (<>
            <Link href="/login" className="rounded-lg px-3 py-3 hover:bg-white/10">Sign in</Link>
            <Link href="/register" className="btn btn-primary mt-1">Create account</Link>
          </>)}
        </nav>
      )}
    </header>
  );
}
