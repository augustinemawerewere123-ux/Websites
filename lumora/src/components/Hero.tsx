"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { img } from "@/lib/image";
import type { Card } from "@/lib/types";

export default function Hero({ items }: { items: Card[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || items.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 8000);
    return () => clearInterval(t);
  }, [paused, items.length]);
  if (!items.length) return null;

  return (
    <section className="relative h-[78vh] min-h-[520px] max-h-[860px] w-full overflow-hidden" aria-roledescription="carousel" aria-label="Featured" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {items.map((c, idx) => {
        const bg = img(c.backdrop, "w1280");
        return (
          <div key={`${c.type}${c.id}`} className={`absolute inset-0 transition-opacity duration-1000 ${idx === i ? "opacity-100" : "opacity-0 pointer-events-none"}`} aria-hidden={idx !== i}>
            {bg && <Image src={bg} alt="" fill priority={idx === 0} sizes="100vw" className="object-cover object-top scale-105 animate-[fade-up_1.2s_ease-out]" />}
            <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/60 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-ink/40" />
            <div className="absolute inset-x-0 bottom-0 px-4 sm:px-8 pb-20 sm:pb-24 max-w-3xl">
              <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-accent-2 ring-1 ring-accent/30">Featured · #{idx + 1} trending</p>
              <h1 className="font-display text-4xl sm:text-6xl font-bold leading-[1.05] text-balance drop-shadow-lg">{c.title}</h1>
              <div className="mt-3 flex items-center gap-3 text-sm text-gray-300">
                {c.rating > 0 && <span className="font-semibold text-accent-2">★ {c.rating.toFixed(1)}</span>}
                {c.year && <span>{c.year}</span>}
                <span className="rounded border border-white/30 px-1.5 text-xs uppercase">{c.type === "tv" ? "TV" : c.type}</span>
              </div>
              {c.overview && <p className="mt-4 line-clamp-3 max-w-xl text-gray-200/90 text-pretty">{c.overview}</p>}
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href={`/${c.type}/${c.id}`} className="btn btn-primary"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z" /></svg>Watch now</Link>
                <Link href={`/${c.type}/${c.id}`} className="btn btn-ghost">More info</Link>
              </div>
            </div>
          </div>
        );
      })}
      {items.length > 1 && (
        <div className="absolute bottom-8 right-4 sm:right-8 flex gap-2" role="tablist" aria-label="Choose featured title">
          {items.map((c, idx) => <button key={c.id} role="tab" aria-selected={idx === i} aria-label={`Show ${c.title}`} onClick={() => setI(idx)} className={`h-1.5 rounded-full transition-all ${idx === i ? "w-8 bg-accent" : "w-3 bg-white/40 hover:bg-white/70"}`} />)}
        </div>
      )}
    </section>
  );
}
