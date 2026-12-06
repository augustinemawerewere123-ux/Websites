import type { PlaybackSource } from "@/lib/types";

export default function ProviderList({ sources }: { sources: PlaybackSource[] }) {
  return (
    <section className="mx-auto mt-8 max-w-7xl px-4 sm:px-8" aria-labelledby="prov">
      <h2 id="prov" className="font-display text-xl font-semibold mb-3">Available playback sources</h2>
      {sources.length ? (
        <ul className="flex flex-wrap gap-2">
          {sources.map((s) => <li key={s.id} className="rounded-xl border border-line bg-white/5 px-3 py-2 text-sm"><span className="font-medium">{s.provider ?? s.label}</span><span className="ml-2 text-xs uppercase text-muted">{s.kind}{s.quality ? ` · ${s.quality}` : ""}</span></li>)}
        </ul>
      ) : <p className="text-sm text-muted">No licensed playback source has been added for this title yet. Watch the trailer instead.</p>}
    </section>
  );
}
