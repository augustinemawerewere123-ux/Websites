import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PosterCard from "@/components/PosterCard";
import { LIST_META, getList } from "@/lib/catalog";

type Props = { params: Promise<{ list: string }>; searchParams: Promise<{ page?: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { list } = await params;
  return { title: LIST_META[list]?.title ?? "Browse" };
}
export const revalidate = 300;

export default async function Browse({ params, searchParams }: Props) {
  const { list } = await params;
  const meta = LIST_META[list];
  if (!meta) notFound();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const items = await getList(list, 30, page);
  return (
    <div className="mx-auto max-w-[1600px] px-4 sm:px-8 pt-24">
      <h1 className="font-display text-3xl sm:text-4xl font-bold">{meta.title}</h1>
      {!items.length ? <p className="mt-8 text-muted">Nothing here yet. Titles appear after the first sync.</p> : (
        <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-x-4 gap-y-8">{items.map((c) => <PosterCard key={`${c.type}${c.id}`} item={c} className="w-full" />)}</div>
      )}
      <div className="mt-10 flex justify-center gap-3">
        {page > 1 && <Link className="btn btn-ghost" href={`/browse/${list}?page=${page - 1}`}>← Previous</Link>}
        {items.length >= 30 && <Link className="btn btn-ghost" href={`/browse/${list}?page=${page + 1}`}>Next →</Link>}
      </div>
    </div>
  );
}
