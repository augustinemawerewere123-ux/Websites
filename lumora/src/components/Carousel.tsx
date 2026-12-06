"use client";
import { useRef } from "react";

export default function Carousel({ children, label }: { children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  return (
    <div className="group/car relative">
      <div ref={ref} role="list" aria-label={label} className="no-scrollbar flex gap-3 sm:gap-4 overflow-x-auto scroll-smooth snap-x snap-mandatory px-4 sm:px-8 scroll-px-4 sm:scroll-px-8 pb-2 pt-1">{children}</div>
      {(["l", "r"] as const).map((s) => (
        <button key={s} onClick={() => scroll(s === "l" ? -1 : 1)} aria-label={s === "l" ? "Scroll left" : "Scroll right"}
          className={`absolute top-0 bottom-8 ${s === "l" ? "left-0 bg-gradient-to-r" : "right-0 bg-gradient-to-l"} from-ink/90 to-transparent w-12 hidden md:grid place-items-center opacity-0 group-hover/car:opacity-100 transition-opacity focus-visible:opacity-100`}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={s === "l" ? "m15 5-7 7 7 7" : "m9 5 7 7-7 7"} /></svg>
        </button>
      ))}
    </div>
  );
}
