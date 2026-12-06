import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import PosterCard from "@/components/PosterCard";
import SearchFilters from "@/components/SearchFilters";
import { getGenres, searchTitles } from "@/lib/catalog";
import { img } from "@/lib/image";
import { parseKinds, searchQuery } from "@/lib/validators";

type Props = { searchParams: Promise<Record<string, string | undefined>> };
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = (await searchParams).q;
  return { title: q ? `Search: ${q}` : "Browse", robots: { index: false } };
}

const PAGE = 24;

export default async function SearchPage({ searchParams }: Props) {
  const raw = await searchParams;
  const parsed = searchQuery.safeParse(raw);
  const p = parsed.success ? parsed.data : { page: 1 as number };
  const [genres, result] = await Promise.all([getGenres(), searchTitles({ ...p, kinds: parseKinds((p as any).kinds), limit: PAGE })]);
  const pages = Math.ceil(result.total / PAGE);
  const qs = (page: number) => { const n = new URLSearchParams(Object.entries(raw).filter(([, v]) => v) as [string, string][]); n.set("page", String(page)); return `/search?${n}`; };
  const page = (p as any).page ?? 1;

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-24 sm:px-8">
      <h1 className="font-display text-3xl font-bold sm:text-4xl">{(p as any).q ? <>Results for “{(p as any).q}”</> : "Browse the catalogue"}</h1>
      <div className="mt-5"><Suspense><SearchFilters genres={genres} /></Suspense></div>

      {!!result.people.length && (
        <section className="mt-8" aria-labelledby="ppl">
          <h2 id="ppl" className="mb-3 text-sm uppercase tracking-wider text-muted">People</h2>
          <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
            {result.people.map((x) => (
              <Link key={x.id} href={`/person/${x.id}`} className="group w-24 shrink-0 text-center">
                <div className="relative mx-auto h-20 w-20 overflow-hidden rounded-full bg-card ring-1 ring-white/10 group-hover:ring-2 group-hover:ring-accent">{img(x.profile, "w185") && <Image src={img(x.profile, "w185")!} alt={x.name} fill sizes="80px" className="object-cover" />}</div>
                <p className="mt-2 truncate text-xs">{x.name}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <p className="mt-6 text-sm text-muted" aria-live="polite">{result.total ? `${result.total.toLocaleString()} titles` : "No titles found"}</p>
      {result.items.length > 0 ? (
        <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-x-4 gap-y-8">{result.items.map((c) => <PosterCard key={`${c.type}${c.id}`} item={c} className="w-full" />)}</div>
      ) : (
        <div className="mt-10 rounded-2xl border border-dashed border-line p-10 text-center text-muted">Try fewer filters or a different spelling.</div>
      )}
      {pages > 1 && (
        <nav className="mt-10 flex items-center justify-center gap-3" aria-label="Pagination">
          {page > 1 && <Link className="btn btn-ghost" href={qs(page - 1)}>← Previous</Link>}
          <span className="text-sm text-muted">Page {page} of {pages.toLocaleString()}</span>
          {page < pages && <Link className="btn btn-ghost" href={qs(page + 1)}>Next →</Link>}
        </nav>
      )}
    </div>
  );
}
