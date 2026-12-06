import Image from "next/image";
import Link from "next/link";
import Carousel from "./Carousel";
import { img } from "@/lib/image";
import type { Person } from "@/lib/types";

export default function CastRow({ cast }: { cast: Person[] }) {
  if (!cast.length) return null;
  return (
    <section className="mt-10" aria-labelledby="cast">
      <h2 id="cast" className="font-display text-xl sm:text-2xl font-semibold px-4 sm:px-8 mb-3">Cast</h2>
      <Carousel label="Cast">
        {cast.slice(0, 18).map((p) => (
          <Link role="listitem" key={p.id} href={`/person/${p.id}`} className="group w-[110px] shrink-0 snap-start text-center">
            <div className="relative mx-auto aspect-square w-24 overflow-hidden rounded-full bg-card ring-1 ring-white/10 transition group-hover:ring-2 group-hover:ring-accent">
              {img(p.profile, "w185") ? <Image src={img(p.profile, "w185")!} alt={p.name} fill sizes="96px" className="object-cover" /> : <span className="grid h-full place-items-center text-2xl text-muted">{p.name[0]}</span>}
            </div>
            <p className="mt-2 truncate text-sm font-medium">{p.name}</p>
            <p className="truncate text-xs text-muted">{p.character}</p>
          </Link>
        ))}
      </Carousel>
    </section>
  );
}
