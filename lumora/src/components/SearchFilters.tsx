"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const LANGS = [["", "Any language"], ["en", "English"], ["ja", "Japanese"], ["ko", "Korean"], ["fr", "French"], ["es", "Spanish"], ["de", "German"], ["hi", "Hindi"], ["it", "Italian"], ["zh", "Chinese"]];

export default function SearchFilters({ genres }: { genres: { id: number; name: string }[] }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  useEffect(() => setQ(sp.get("q") ?? ""), [sp]);

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    next.delete("page");
    router.push(`${path}?${next.toString()}`);
  };
  const kinds = (sp.get("kinds") ?? "").split(",").filter(Boolean);
  const toggleKind = (k: string) => set({ kinds: (kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k]).join(",") || null });
  const thisYear = new Date().getFullYear();

  return (
    <form className="glass rounded-2xl p-4 grid gap-4 md:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); set({ q: q.trim() || null }); }} role="search" aria-label="Search filters">
      <div className="md:col-span-2 lg:col-span-4 flex gap-2">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search movies, TV, anime…" aria-label="Search query" />
        <button className="btn btn-primary">Search</button>
      </div>
      <div>
        <span className="label">Type</span>
        <div className="flex gap-2">{[["movie", "Movies"], ["tv", "TV"], ["anime", "Anime"]].map(([k, l]) => <button type="button" key={k} onClick={() => toggleKind(k)} aria-pressed={kinds.includes(k)} className={`rounded-full border px-3 py-1.5 text-sm ${kinds.includes(k) ? "border-accent bg-accent/15" : "border-line text-gray-300 hover:border-white/30"}`}>{l}</button>)}</div>
      </div>
      <label><span className="label">Genre</span>
        <select className="input" value={sp.get("genre") ?? ""} onChange={(e) => set({ genre: e.target.value || null })}><option value="">All genres</option>{genres.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-2">
        <label><span className="label">From year</span><input className="input" type="number" min={1900} max={thisYear + 3} placeholder="1990" defaultValue={sp.get("yearFrom") ?? ""} onBlur={(e) => set({ yearFrom: e.target.value || null })} /></label>
        <label><span className="label">To year</span><input className="input" type="number" min={1900} max={thisYear + 3} placeholder={String(thisYear)} defaultValue={sp.get("yearTo") ?? ""} onBlur={(e) => set({ yearTo: e.target.value || null })} /></label>
      </div>
      <label><span className="label">Minimum rating</span>
        <select className="input" value={sp.get("rating") ?? ""} onChange={(e) => set({ rating: e.target.value || null })}><option value="">Any</option>{[5, 6, 7, 8, 9].map((r) => <option key={r} value={r}>{r}+ ★</option>)}</select></label>
      <label><span className="label">Language</span>
        <select className="input" value={sp.get("lang") ?? ""} onChange={(e) => set({ lang: e.target.value || null })}>{LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label><span className="label">Sort by</span>
        <select className="input" value={sp.get("sort") ?? ""} onChange={(e) => set({ sort: e.target.value || null })}><option value="">{sp.get("q") ? "Best match" : "Popularity"}</option><option value="popularity">Popularity</option><option value="rating">Rating</option><option value="newest">Newest</option></select></label>
      <div className="flex items-end"><button type="button" className="btn btn-ghost w-full" onClick={() => router.push(path)}>Reset filters</button></div>
    </form>
  );
}
