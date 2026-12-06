"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import type { MediaType } from "@/lib/types";

interface Props { type: MediaType; id: number; title: string; poster: string | null; signedIn: boolean; initial: { watchlist: boolean; favourite: boolean; rating: number } }

export default function LibraryButtons({ type, id, title, poster, signedIn, initial }: Props) {
  const [s, setS] = useState(initial);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const next = typeof window === "undefined" ? "" : window.location.pathname;

  if (!signedIn) {
    return <Link href={`/login?next=${encodeURIComponent(next || `/${type}/${id}`)}`} className="btn btn-ghost">＋ Sign in to save</Link>;
  }

  const toggle = (list: "watchlist" | "favourite") => start(async () => {
    const on = !s[list];
    setS((p) => ({ ...p, [list]: on })); // optimistic
    const res = await fetch(`/api/library/${list === "watchlist" ? "watchlist" : "favourites"}`, {
      method: on ? "POST" : "DELETE", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(on ? { type, id, title, poster } : { type, id }),
    });
    if (!res.ok) { setS((p) => ({ ...p, [list]: !on })); setMsg("Couldn't save, try again."); }
  });
  const rate = (score: number) => start(async () => {
    const prev = s.rating;
    setS((p) => ({ ...p, rating: score }));
    const res = await fetch("/api/ratings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, id, score }) });
    if (!res.ok) { setS((p) => ({ ...p, rating: prev })); setMsg("Couldn't save rating."); }
  });

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className={`btn ${s.watchlist ? "btn-primary" : "btn-ghost"}`} onClick={() => toggle("watchlist")} disabled={pending} aria-pressed={s.watchlist}>{s.watchlist ? "✓ In watchlist" : "＋ Watchlist"}</button>
      <button className={`btn btn-ghost ${s.favourite ? "!text-accent !border-accent/50" : ""}`} onClick={() => toggle("favourite")} disabled={pending} aria-pressed={s.favourite} aria-label="Favourite">{s.favourite ? "♥ Favourite" : "♡ Favourite"}</button>
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Your rating">
        {[2, 4, 6, 8, 10].map((n) => (
          <button key={n} role="radio" aria-checked={s.rating >= n} aria-label={`Rate ${n} out of 10`} onClick={() => rate(n)} className={`text-2xl leading-none transition hover:scale-125 ${s.rating >= n ? "text-accent-2" : "text-white/25"}`}>★</button>
        ))}
        {s.rating > 0 && <span className="ml-1 text-xs text-muted">{s.rating}/10</span>}
      </div>
      {msg && <span role="alert" className="text-sm text-red-400">{msg}</span>}
    </div>
  );
}
