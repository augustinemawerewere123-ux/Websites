"use client";
import { useEffect, useState } from "react";

export default function Trailer({ youtubeKey, title }: { youtubeKey: string; title: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [open]);
  return (
    <>
      <button className="btn btn-ghost" onClick={() => setOpen(true)}>▶ Trailer</button>
      {open && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-black/85 p-4" role="dialog" aria-modal="true" aria-label={`${title} trailer`} onClick={() => setOpen(false)}>
          <div className="relative aspect-video w-full max-w-5xl overflow-hidden rounded-2xl bg-black shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <iframe src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeKey)}?autoplay=1&rel=0`} title={`${title} trailer`} className="h-full w-full" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          </div>
          <button className="absolute right-5 top-5 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-xl hover:bg-white/25" aria-label="Close trailer" onClick={() => setOpen(false)}>✕</button>
        </div>
      )}
    </>
  );
}
