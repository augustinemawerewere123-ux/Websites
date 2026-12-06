"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PlaybackSource } from "@/lib/types";

interface Props {
  sources: PlaybackSource[];
  title: string;
  subtitle?: string;
  poster?: string | null;
  media: { type: "movie" | "tv" | "anime"; id: number; season: number; episode: number; posterPath: string | null };
  startAt: number;
  signedIn: boolean;
  backHref: string;
  nextHref?: string;
}

const fmt = (s: number) => {
  if (!isFinite(s)) return "0:00";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  return `${h ? h + ":" + String(m).padStart(2, "0") : m}:${String(sec).padStart(2, "0")}`;
};

type Panel = null | "settings" | "sources";

export default function Player({ sources, title, subtitle, poster, media, startAt, signedIn, backHref, nextHref }: Props) {
  const [idx, setIdx] = useState(0);
  const src = sources[idx];
  const video = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<any>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastSave = useRef(0);
  const resumed = useRef(false);
  const retries = useRef(0);
  const native = useRef(false); // true when the browser plays HLS itself (Safari, recent Chrome)

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errMsg, setErrMsg] = useState("");
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [vol, setVol] = useState(1);
  const [muted, setMuted] = useState(false);
  const [fs, setFs] = useState(false);
  const [showUi, setShowUi] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [levels, setLevels] = useState<{ height: number; index: number }[]>([]);
  const [level, setLevel] = useState(-1);
  const [rate, setRate] = useState(1);
  const [track, setTrack] = useState(-1);
  const [ended, setEnded] = useState(false);
  const [reported, setReported] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const isEmbed = src?.kind === "embed";

  // ── persist progress ──
  const save = useCallback((force = false) => {
    const v = video.current;
    if (!signedIn || !v || !v.duration || isEmbed) return;
    const now = Date.now();
    if (!force && now - lastSave.current < 10000) return;
    lastSave.current = now;
    const body = JSON.stringify({ type: media.type, id: media.id, season: media.season, episode: media.episode, title: subtitle ? `${title} · ${subtitle}` : title, poster: media.posterPath, progress: v.currentTime, duration: v.duration });
    if (force && navigator.sendBeacon) navigator.sendBeacon("/api/progress", new Blob([body], { type: "text/plain" }));
    else fetch("/api/progress", { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
  }, [signedIn, media, title, subtitle, isEmbed]);

  useEffect(() => {
    const onHide = () => save(true);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && onHide());
    return () => { window.removeEventListener("pagehide", onHide); save(true); };
  }, [save]);

  // ── load a source ──
  useEffect(() => {
    const v = video.current;
    setStatus("loading"); setErrMsg(""); setLevels([]); setLevel(-1); setTrack(-1); setEnded(false); setBuffering(true); setReported(false);
    resumed.current = false; retries.current = 0; native.current = false;
    if (!src) return;
    if (src.kind === "embed") { setStatus("ready"); return; }
    if (!v) return;
    let destroyed = false;

    const fail = (msg: string) => { if (!destroyed) { setErrMsg(msg); setStatus("error"); setBuffering(false); } };

    if (src.kind === "hls") {
      // Prefer hls.js (consistent quality switching); fall back to native HLS where MSE is unavailable (iPhone Safari).
      import("hls.js").then(({ default: Hls }) => {
        if (destroyed) return;
        if (!Hls.isSupported()) {
          if (v.canPlayType("application/vnd.apple.mpegurl")) { native.current = true; v.src = src.url; return; }
          return fail("This browser can't play HLS streams.");
        }
        const hls = new Hls({ capLevelToPlayerSize: true, maxBufferLength: 40, enableWorker: true, manifestLoadingMaxRetry: 1, manifestLoadingRetryDelay: 500, levelLoadingMaxRetry: 2, fragLoadingMaxRetry: 3 });
        hlsRef.current = hls;
        hls.loadSource(src.url);
        hls.attachMedia(v);
        hls.on(Hls.Events.MANIFEST_PARSED, (_e: unknown, d: { levels: { height: number }[] }) => setLevels(d.levels.map((l, index) => ({ height: l.height, index })).filter((l) => l.height).sort((a, b) => b.height - a.height)));
        hls.on(Hls.Events.ERROR, (_e: unknown, d: any) => {
          if (!d.fatal) return;
          const code = d.response?.code ?? 0;
          if (d.type === Hls.ErrorTypes.NETWORK_ERROR && code >= 400 && code < 500) { fail(code === 404 ? "This stream could not be found (404)." : `The stream refused access (HTTP ${code}).`); return; }
          if (d.type === Hls.ErrorTypes.NETWORK_ERROR && retries.current++ < 2) { hls.startLoad(); return; }
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR && retries.current++ < 2) { hls.recoverMediaError(); return; }
          fail(d.type === Hls.ErrorTypes.NETWORK_ERROR ? "The stream could not be reached." : "The stream could not be decoded.");
        });
      }).catch(() => fail("Could not load the video engine."));
    } else {
      v.src = src.url;
    }
    return () => { destroyed = true; hlsRef.current?.destroy(); hlsRef.current = null; v.removeAttribute("src"); v.load(); };
  }, [src, attempt]);

  // ── video events ──
  const onLoadedMeta = () => {
    const v = video.current!;
    setDur(v.duration); setStatus("ready");
    if (!resumed.current && startAt > 5 && startAt < v.duration - 30) v.currentTime = startAt;
    resumed.current = true;
    v.play().catch(() => setPlaying(false)); // may be blocked by autoplay policy; user can press play
  };
  const onTime = () => {
    const v = video.current!;
    setTime(v.currentTime);
    if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
    if (!v.paused) save();
  };
  const toggle = useCallback(() => { const v = video.current; if (!v) return; v.paused ? v.play().catch(() => {}) : v.pause(); }, []);
  const seek = (t: number) => { const v = video.current; if (v) v.currentTime = Math.max(0, Math.min(v.duration || 0, t)); };
  const setVolume = (n: number) => { const v = video.current; if (!v) return; v.volume = n; v.muted = n === 0; setVol(n); setMuted(n === 0); };
  const toggleMute = () => { const v = video.current; if (!v) return; v.muted = !v.muted; setMuted(v.muted); };
  const toggleFs = useCallback(() => { if (document.fullscreenElement) document.exitFullscreen(); else box.current?.requestFullscreen?.().catch(() => {}); }, []);
  useEffect(() => { const f = () => setFs(!!document.fullscreenElement); document.addEventListener("fullscreenchange", f); return () => document.removeEventListener("fullscreenchange", f); }, []);

  const setQuality = (l: number) => { setLevel(l); if (hlsRef.current) hlsRef.current.currentLevel = l; };
  const setSpeed = (r: number) => { setRate(r); if (video.current) video.current.playbackRate = r; };
  const pickTrack = (i: number) => {
    const v = video.current; if (!v) return;
    Array.from(v.textTracks).forEach((t, n) => (t.mode = n === i ? "showing" : "disabled"));
    setTrack(i);
  };

  // default subtitle
  useEffect(() => {
    if (status !== "ready" || !src?.subtitles.length) return;
    const d = src.subtitles.findIndex((s) => s.isDefault);
    if (d >= 0) setTimeout(() => pickTrack(d), 100);
  }, [status, src]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── auto-hide controls ──
  const wake = useCallback(() => {
    setShowUi(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowUi(false), 3200);
  }, []);
  useEffect(() => { wake(); return () => clearTimeout(hideTimer.current); }, [wake]);

  // ── keyboard ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isEmbed || (e.target as HTMLElement)?.tagName === "INPUT" && (e.target as HTMLInputElement).type === "text") return;
      const v = video.current; if (!v) return;
      switch (e.key) {
        case " ": case "k": e.preventDefault(); toggle(); break;
        case "ArrowRight": e.preventDefault(); seek(v.currentTime + 10); break;
        case "ArrowLeft": e.preventDefault(); seek(v.currentTime - 10); break;
        case "ArrowUp": e.preventDefault(); setVolume(Math.min(1, v.volume + 0.1)); break;
        case "ArrowDown": e.preventDefault(); setVolume(Math.max(0, v.volume - 0.1)); break;
        case "m": toggleMute(); break;
        case "f": toggleFs(); break;
        case "c": if (src?.subtitles.length) pickTrack(track >= 0 ? -1 : 0); break;
        default: return;
      }
      wake();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const nextSource = () => { if (idx < sources.length - 1) setIdx(idx + 1); };
  const report = async () => {
    setReported(true);
    await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceId: src?.id, type: media.type, id: media.id, reason: "broken", message: errMsg || "Reported from player" }) }).catch(() => {});
  };

  if (!sources.length) {
    return (
      <div className="grid min-h-screen place-items-center bg-black px-6 text-center">
        <div className="max-w-md">
          <h1 className="font-display text-2xl font-semibold">No playback source available</h1>
          <p className="mt-2 text-muted">There is no licensed source for <strong>{title}</strong> yet. Check back soon, or watch the trailer on the title page.</p>
          <Link href={backHref} className="btn btn-primary mt-6">Back to title</Link>
        </div>
      </div>
    );
  }

  const pct = dur ? (time / dur) * 100 : 0;
  const bufPct = dur ? (buffered / dur) * 100 : 0;

  return (
    <div ref={box} className={`relative h-screen w-full select-none overflow-hidden bg-black ${showUi || !playing ? "" : "cursor-none"}`} onMouseMove={wake} onTouchStart={wake} onMouseLeave={() => playing && setShowUi(false)}>
      {isEmbed ? (
        <iframe key={src.url} src={src.url} title={title} className="absolute inset-0 h-full w-full border-0" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation allow-forms allow-popups-to-escape-sandbox" />
      ) : (
        <video ref={video} className="h-full w-full bg-black" poster={poster ?? undefined} playsInline crossOrigin="anonymous" preload="metadata"
          onLoadedMetadata={onLoadedMeta} onTimeUpdate={onTime} onPlay={() => setPlaying(true)} onPause={() => { setPlaying(false); save(true); }}
          onWaiting={() => setBuffering(true)} onPlaying={() => setBuffering(false)} onCanPlay={() => setBuffering(false)}
          onEnded={() => { setEnded(true); setPlaying(false); save(true); }}
          onVolumeChange={(e) => { setVol(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
          onError={() => { if (src.kind !== "hls" || native.current) { setErrMsg(src.kind === "hls" ? "The stream could not be played." : "The video file could not be loaded."); setStatus("error"); setBuffering(false); } }}
          onClick={() => { panel ? setPanel(null) : toggle(); }} onDoubleClick={toggleFs}>
          {src.subtitles.map((s) => <track key={s.url} kind="subtitles" src={s.url} srcLang={s.language} label={s.label} />)}
        </video>
      )}

      {/* top bar */}
      <div className={`pointer-events-none absolute inset-x-0 top-0 flex items-center gap-3 bg-gradient-to-b from-black/80 to-transparent p-4 transition-opacity ${showUi || isEmbed ? "opacity-100" : "opacity-0"}`}>
        <Link href={backHref} className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full bg-black/50 hover:bg-white/20" aria-label="Back"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg></Link>
        <div className="min-w-0"><p className="truncate font-semibold">{title}</p>{subtitle && <p className="truncate text-sm text-gray-300">{subtitle}</p>}</div>
        <div className="flex-1" />
        {sources.length > 1 && <button className="pointer-events-auto btn btn-ghost !py-1.5 text-sm" onClick={() => setPanel(panel === "sources" ? null : "sources")}>Sources ({idx + 1}/{sources.length})</button>}
      </div>

      {buffering && status !== "error" && !isEmbed && <div className="pointer-events-none absolute inset-0 grid place-items-center" role="status" aria-label="Loading"><div className="h-14 w-14 animate-spin rounded-full border-4 border-white/20 border-t-accent" /></div>}

      {!isEmbed && !playing && status === "ready" && !buffering && !ended && (
        <button onClick={toggle} className="absolute inset-0 m-auto grid h-20 w-20 place-items-center rounded-full bg-accent/90 shadow-2xl hover:scale-105 transition" aria-label="Play"><svg width="34" height="34" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z" /></svg></button>
      )}

      {ended && (
        <div className="absolute inset-0 grid place-items-center bg-black/70 text-center">
          <div><p className="font-display text-2xl font-semibold">Finished</p>
            <div className="mt-5 flex justify-center gap-3">
              <button className="btn btn-ghost" onClick={() => { seek(0); video.current?.play(); setEnded(false); }}>Replay</button>
              {nextHref ? <Link href={nextHref} className="btn btn-primary">Next episode →</Link> : <Link href={backHref} className="btn btn-primary">Back to title</Link>}
            </div></div>
        </div>
      )}

      {status === "error" && (
        <div className="absolute inset-0 grid place-items-center bg-black/85 px-6 text-center" role="alert">
          <div className="max-w-md">
            <p className="font-display text-2xl font-semibold">Playback problem</p>
            <p className="mt-2 text-muted">{errMsg || "This source isn't working right now."}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {idx < sources.length - 1 && <button className="btn btn-primary" onClick={nextSource}>Try another source</button>}
              <button className="btn btn-ghost" onClick={() => setAttempt((a) => a + 1)}>Retry</button>
              <button className="btn btn-ghost" disabled={reported} onClick={report}>{reported ? "Reported — thanks" : signedIn ? "Report broken link" : "Sign in to report"}</button>
            </div>
          </div>
        </div>
      )}

      {/* controls */}
      {!isEmbed && status !== "error" && (
        <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-4 pb-4 pt-16 transition-opacity ${showUi || !playing || panel ? "opacity-100" : "pointer-events-none opacity-0"}`}>
          <div className="group/seek relative h-5 flex items-center">
            <div className="absolute inset-x-0 h-1 rounded-full bg-white/20 group-hover/seek:h-1.5 transition-all"><div className="absolute h-full rounded-full bg-white/30" style={{ width: `${bufPct}%` }} /><div className="absolute h-full rounded-full bg-accent" style={{ width: `${pct}%` }} /></div>
            <input type="range" min={0} max={dur || 0} step={0.1} value={time} onChange={(e) => seek(Number(e.target.value))} aria-label="Seek" aria-valuetext={`${fmt(time)} of ${fmt(dur)}`} className="absolute inset-0 w-full cursor-pointer opacity-0" />
            <div className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-white opacity-0 group-hover/seek:opacity-100 shadow" style={{ left: `${pct}%` }} />
          </div>
          <div className="mt-1 flex items-center gap-1 sm:gap-2">
            <IconBtn label={playing ? "Pause" : "Play"} onClick={toggle}>{playing ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" stroke="none" /> : <path d="M8 5v14l11-7z" fill="currentColor" stroke="none" />}</IconBtn>
            <IconBtn label="Back 10 seconds" onClick={() => seek(time - 10)}><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" /></IconBtn>
            <IconBtn label="Forward 10 seconds" onClick={() => seek(time + 10)}><path d="M21 12a9 9 0 1 1-3-6.7M21 4v5h-5" /></IconBtn>
            <div className="group/vol flex items-center">
              <IconBtn label={muted ? "Unmute" : "Mute"} onClick={toggleMute}><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />{muted || vol === 0 ? <path d="m17 9 5 6m0-6-5 6" /> : <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" />}</IconBtn>
              <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : vol} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" className="w-0 accent-[var(--color-accent)] opacity-0 transition-all group-hover/vol:w-20 group-hover/vol:opacity-100 focus:w-20 focus:opacity-100" />
            </div>
            <span className="ml-1 text-xs tabular-nums text-gray-300 sm:text-sm">{fmt(time)} / {fmt(dur)}</span>
            <div className="flex-1" />
            {nextHref && <Link href={nextHref} className="hidden text-sm text-gray-300 hover:text-white sm:block">Next ›</Link>}
            <div className="relative">
              <IconBtn label="Settings" onClick={() => setPanel(panel === "settings" ? null : "settings")}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></IconBtn>
              {panel === "settings" && (
                <div className="glass absolute bottom-full right-0 mb-2 max-h-[60vh] w-64 overflow-y-auto rounded-xl p-2 text-sm shadow-2xl" role="menu">
                  <Group title="Quality">
                    <Opt on={level === -1} onClick={() => setQuality(-1)}>Auto</Opt>
                    {levels.map((l) => <Opt key={l.index} on={level === l.index} onClick={() => setQuality(l.index)}>{l.height}p</Opt>)}
                    {!levels.length && <p className="px-3 py-1 text-xs text-muted">{src.quality ? `Source: ${src.quality}` : "Single quality"}</p>}
                  </Group>
                  <Group title="Speed">{[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => <Opt key={r} on={rate === r} onClick={() => setSpeed(r)}>{r === 1 ? "Normal" : `${r}×`}</Opt>)}</Group>
                  <Group title="Subtitles">
                    <Opt on={track === -1} onClick={() => pickTrack(-1)}>Off</Opt>
                    {src.subtitles.map((s, n) => <Opt key={s.url} on={track === n} onClick={() => pickTrack(n)}>{s.label}</Opt>)}
                    {!src.subtitles.length && <p className="px-3 py-1 text-xs text-muted">None available</p>}
                  </Group>
                </div>
              )}
            </div>
            <IconBtn label={fs ? "Exit fullscreen" : "Fullscreen"} onClick={toggleFs}><path d={fs ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} /></IconBtn>
          </div>
        </div>
      )}

      {panel === "sources" && (
        <div className="glass absolute right-4 top-16 w-72 rounded-xl p-2 text-sm shadow-2xl" role="menu">
          <p className="px-3 py-2 text-xs uppercase tracking-wider text-muted">Playback sources</p>
          {sources.map((s, n) => <Opt key={s.id} on={n === idx} onClick={() => { setIdx(n); setPanel(null); }}>{s.label}{s.quality ? ` · ${s.quality}` : ""}<span className="ml-1 text-xs text-muted">{s.kind.toUpperCase()}</span></Opt>)}
          {src.licenseNote && <p className="px-3 pb-2 pt-1 text-xs text-muted">{src.licenseNote}</p>}
        </div>
      )}
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className="grid h-10 w-10 place-items-center rounded-full text-white hover:bg-white/15 focus-visible:bg-white/15">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
    </button>
  );
}
const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (<div className="mb-1"><p className="px-3 py-1.5 text-xs uppercase tracking-wider text-muted">{title}</p>{children}</div>);
const Opt = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button role="menuitemradio" aria-checked={on} onClick={onClick} className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left hover:bg-white/10 ${on ? "text-accent-2" : ""}`}>
    <span>{children}</span>{on && <span aria-hidden>✓</span>}
  </button>
);
