import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import PosterCard from "@/components/PosterCard";
import { getPerson } from "@/lib/catalog";
import { img } from "@/lib/image";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getPerson(Number((await params).id));
  return { title: p?.name ?? "Person", description: p?.bio?.slice(0, 160) };
}

export default async function PersonPage({ params }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const p = await getPerson(id);
  if (!p) notFound();
  return (
    <div className="mx-auto max-w-7xl px-4 pt-28 sm:px-8">
      <div className="flex flex-col gap-8 md:flex-row">
        <div className="relative mx-auto aspect-[2/3] w-56 shrink-0 overflow-hidden rounded-2xl bg-card ring-1 ring-white/10 md:mx-0">
          {img(p.profile, "w500") ? <Image src={img(p.profile, "w500")!} alt={p.name} fill sizes="224px" className="object-cover" priority /> : <div className="grid h-full place-items-center text-5xl text-muted">{p.name[0]}</div>}
        </div>
        <div>
          <h1 className="font-display text-4xl font-bold">{p.name}</h1>
          <p className="mt-2 text-sm text-muted">{[p.department, p.birthday, p.birthplace].filter(Boolean).join(" · ")}</p>
          {p.bio && <p className="mt-5 max-w-3xl whitespace-pre-line leading-relaxed text-gray-200 line-clamp-[12]">{p.bio}</p>}
        </div>
      </div>
      {p.credits.length > 0 && (
        <section className="mt-12" aria-labelledby="known">
          <h2 id="known" className="font-display text-2xl font-semibold mb-4">Known for</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-x-4 gap-y-8">{p.credits.map((c) => <PosterCard key={`${c.type}${c.id}`} item={c} className="w-full" />)}</div>
        </section>
      )}
    </div>
  );
}
