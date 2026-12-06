import PosterCard from "./PosterCard";
import EmptyState from "./EmptyState";
import type { UserEntry } from "@/lib/user";

export default function LibraryGrid({ title, items, empty }: { title: string; items: UserEntry[]; empty: string }) {
  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-24 sm:px-8">
      <h1 className="font-display text-3xl font-bold sm:text-4xl">{title}</h1>
      {!items.length ? <div className="-mx-4 sm:-mx-8"><EmptyState title="Nothing here yet" body={empty} cta={{ href: "/", label: "Discover titles" }} /></div> : (
        <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-x-4 gap-y-8">
          {items.map((c) => {
            const href = c.season !== undefined && c.type === "tv" ? `/watch/tv/${c.id}/${c.season || 1}/${c.episode || 1}` : c.progress !== undefined && c.type === "movie" ? `/watch/movie/${c.id}` : undefined;
            return <PosterCard key={`${c.type}${c.id}${c.season ?? ""}${c.episode ?? ""}`} item={{ ...c, rating: 0 }} href={href} className="w-full" progress={c.duration ? ((c.progress ?? 0) / c.duration) * 100 : undefined} />;
          })}
        </div>
      )}
    </div>
  );
}
