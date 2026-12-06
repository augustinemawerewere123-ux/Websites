"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { img } from "@/lib/image";
import type { Card, Person } from "@/lib/types";

const href = (c: Card) => `/${c.type}/${c.id}`;

export default function SearchBox() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ titles: Card[]; people: Person[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) { setRes(null); return; }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await fetch(`/api/suggest?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal });
        if (r.ok) { setRes(await r.json()); setActive(-1); }
      } catch { /* aborted */ } finally { setLoading(false); }
    }, 220);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const submit = (e: React.FormEvent) => { e.preventDefault(); if (!q.trim()) return; setOpen(false); router.push(`/search?q=${encodeURIComponent(q.trim())}`); };
  const titles = res?.titles ?? [];
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, titles.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); setOpen(false); router.push(href(titles[active])); }
    else if (e.key === "Escape") setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <form onSubmit={submit} role="search" className={`flex items-center rounded-full border border-line bg-white/5 transition-all ${open ? "w-56 sm:w-80 bg-surface" : "w-10 sm:w-56"} overflow-hidden`}>
        <button type="button" onClick={() => { setOpen(true); input.current?.focus(); }} className="grid h-10 w-10 shrink-0 place-items-center text-gray-300" aria-label="Search">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        </button>
        <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
          placeholder="Search titles, people…" aria-label="Search" autoComplete="off" role="combobox" aria-expanded={open && !!res} aria-controls="search-suggest"
          className={`bg-transparent outline-none text-sm pr-3 min-w-0 flex-1 ${open ? "" : "hidden sm:block"}`} />
      </form>
      {open && q.trim().length >= 2 && (
        <div id="search-suggest" role="listbox" className="glass absolute right-0 top-full mt-2 w-[min(92vw,26rem)] rounded-2xl p-2 shadow-2xl animate-fade-up">
          {loading && !res && <p className="p-3 text-sm text-muted">Searching…</p>}
          {res && !titles.length && !res.people.length && <p className="p-3 text-sm text-muted">No matches for “{q}”.</p>}
          {titles.map((c, i) => (
            <Link key={`${c.type}${c.id}`} href={href(c)} onClick={() => setOpen(false)} role="option" aria-selected={i === active} className={`flex items-center gap-3 rounded-xl p-2 ${i === active ? "bg-white/15" : "hover:bg-white/10"}`}>
              <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-md bg-card">{img(c.poster, "w92") && <Image src={img(c.poster, "w92")!} alt="" fill sizes="40px" className="object-cover" />}</div>
              <div className="min-w-0"><p className="truncate text-sm font-medium">{c.title}</p><p className="text-xs text-muted capitalize">{c.type === "tv" ? "TV" : c.type}{c.year ? ` · ${c.year}` : ""}{c.rating ? ` · ★ ${c.rating.toFixed(1)}` : ""}</p></div>
            </Link>
          ))}
          {!!res?.people.length && <p className="px-3 pt-2 pb-1 text-xs uppercase tracking-wider text-muted">People</p>}
          {res?.people.map((p) => (
            <Link key={p.id} href={`/person/${p.id}`} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl p-2 hover:bg-white/10">
              <div className="relative h-10 w-10 overflow-hidden rounded-full bg-card">{img(p.profile, "w92") && <Image src={img(p.profile, "w92")!} alt="" fill sizes="40px" className="object-cover" />}</div>
              <div><p className="text-sm font-medium">{p.name}</p><p className="text-xs text-muted">{p.job}</p></div>
            </Link>
          ))}
          <Link href={`/search?q=${encodeURIComponent(q.trim())}`} onClick={() => setOpen(false)} className="mt-1 block rounded-xl p-3 text-center text-sm text-accent-2 hover:bg-white/10">See all results →</Link>
        </div>
      )}
    </div>
  );
}
