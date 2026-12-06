import Image from "next/image";
import { img } from "@/lib/image";

interface Props {
  title: string; tagline?: string | null; backdrop: string | null; poster: string | null; logo?: string | null;
  meta: (string | null | undefined | false)[]; rating?: number; genres?: { id?: number; name: string }[]; overview?: string | null;
  actions: React.ReactNode; extra?: React.ReactNode;
}

export default function TitleHero({ title, tagline, backdrop, poster, meta, rating, genres, overview, actions, extra }: Props) {
  const bg = img(backdrop, "w1280");
  const p = img(poster, "w500");
  return (
    <section className="relative isolate overflow-hidden">
      {bg && <Image src={bg} alt="" fill priority sizes="100vw" className="-z-20 object-cover object-top opacity-50" />}
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/70 to-ink/30" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink/90 via-ink/40 to-transparent" />
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 pb-10 pt-28 sm:px-8 md:flex-row md:items-end md:pt-40">
        <div className="relative mx-auto aspect-[2/3] w-52 shrink-0 overflow-hidden rounded-2xl bg-card shadow-2xl ring-1 ring-white/10 md:mx-0 md:w-72">
          {p ? <Image src={p} alt={`${title} poster`} fill priority sizes="288px" className="object-cover" /> : <div className="grid h-full place-items-center p-4 text-center text-muted">{title}</div>}
        </div>
        <div className="min-w-0 flex-1 animate-fade-up">
          <h1 className="font-display text-4xl font-bold leading-tight text-balance sm:text-5xl">{title}</h1>
          {tagline && <p className="mt-1 italic text-gray-300">{tagline}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-300">
            {!!rating && rating > 0 && <span className="rounded-md bg-accent-2/15 px-2 py-0.5 font-semibold text-accent-2">★ {rating.toFixed(1)}</span>}
            {meta.filter(Boolean).map((m, i) => <span key={i}>{m}</span>)}
          </div>
          {!!genres?.length && <div className="mt-4 flex flex-wrap gap-2">{genres.map((g) => <span key={g.name} className="rounded-full border border-line bg-white/5 px-3 py-1 text-xs">{g.name}</span>)}</div>}
          {overview && <p className="mt-5 max-w-3xl leading-relaxed text-gray-200/90 text-pretty">{overview}</p>}
          {extra}
          <div className="mt-6 flex flex-wrap items-center gap-3">{actions}</div>
        </div>
      </div>
    </section>
  );
}
