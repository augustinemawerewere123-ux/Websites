import Image from "next/image";
import Link from "next/link";
import { img } from "@/lib/image";
import type { Card } from "@/lib/types";

export default function PosterCard({ item, priority = false, progress, href, className = "w-[140px] sm:w-[170px]" }: { item: Pick<Card, "type" | "id" | "title" | "poster"> & Partial<Card>; priority?: boolean; progress?: number; href?: string; className?: string }) {
  const src = img(item.poster, "w342");
  return (
    <Link href={href ?? `/${item.type}/${item.id}`} className={`group relative block shrink-0 snap-start ${className}`} title={item.title}>
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-card ring-1 ring-white/5 transition duration-300 group-hover:-translate-y-1 group-hover:ring-2 group-hover:ring-accent/70 group-hover:shadow-[0_18px_40px_-12px_rgb(255_90_54/.45)]">
        {src ? (
          <Image src={src} alt={item.title} fill sizes="(max-width:640px) 140px, 170px" className="object-cover transition duration-500 group-hover:scale-105" priority={priority} />
        ) : (
          <div className="grid h-full place-items-center p-3 text-center text-sm text-muted">{item.title}</div>
        )}
        {!!item.rating && item.rating > 0 && (
          <span className="absolute left-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-accent-2 backdrop-blur">★ {item.rating.toFixed(1)}</span>
        )}
        {item.type !== "movie" && <span className="absolute right-2 top-2 rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase backdrop-blur">{item.type === "tv" ? "TV" : "Anime"}</span>}
        {progress !== undefined && <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20"><div className="h-full bg-accent" style={{ width: `${Math.min(100, progress)}%` }} /></div>}
      </div>
      <p className="mt-2 truncate text-sm font-medium text-gray-100">{item.title}</p>
      {item.year ? <p className="text-xs text-muted">{item.year}</p> : null}
    </Link>
  );
}
