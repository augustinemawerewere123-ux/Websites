import Link from "next/link";
import Carousel from "./Carousel";
import PosterCard from "./PosterCard";
import type { Card } from "@/lib/types";

export default function Row({ title, items, href, id }: { title: string; items: Card[]; href?: string; id?: string }) {
  if (!items.length) return null;
  return (
    <section className="mt-10 animate-fade-up" aria-labelledby={id ?? title}>
      <div className="flex items-end justify-between px-4 sm:px-8 mb-3">
        <h2 id={id ?? title} className="font-display text-xl sm:text-2xl font-semibold">{title}</h2>
        {href && <Link href={href} className="text-sm text-muted hover:text-white">See all →</Link>}
      </div>
      <Carousel label={title}>{items.map((c, i) => <div role="listitem" key={`${c.type}${c.id}`} className="contents"><PosterCard item={c} priority={i < 4} /></div>)}</Carousel>
    </section>
  );
}

export function Top10({ items }: { items: Card[] }) {
  if (!items.length) return null;
  return (
    <section className="mt-10" aria-labelledby="top10">
      <h2 id="top10" className="font-display text-xl sm:text-2xl font-semibold px-4 sm:px-8 mb-3">Top 10 this week</h2>
      <Carousel label="Top 10">
        {items.map((c, i) => (
          <div role="listitem" key={c.id} className="relative flex shrink-0 snap-start items-end pl-14 sm:pl-20">
            <span className="absolute left-0 bottom-4 font-display text-[110px] sm:text-[140px] font-black leading-none text-transparent [-webkit-text-stroke:2px_rgb(255_255_255/.35)] select-none" aria-hidden>{i + 1}</span>
            <PosterCard item={c} className="w-[130px] sm:w-[160px] relative" />
          </div>
        ))}
      </Carousel>
    </section>
  );
}

export function RowSkeleton() {
  return (
    <div className="mt-10 px-4 sm:px-8 space-y-3" aria-hidden>
      <div className="skeleton h-6 w-44" />
      <div className="flex gap-4 overflow-hidden">{Array.from({ length: 9 }).map((_, i) => <div key={i} className="skeleton aspect-[2/3] w-[140px] sm:w-[170px] shrink-0" />)}</div>
    </div>
  );
}
