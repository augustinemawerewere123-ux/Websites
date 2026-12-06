# Lumora — movie, TV & anime discovery and streaming platform

A full-stack Next.js application with an automatically-updating catalogue (TMDB + AniList → PostgreSQL),
a custom HLS video player, user accounts, personal recommendations, a powerful search engine and an
admin dashboard with configurable background jobs.

> **Legal model.** Lumora stores *metadata* (titles, posters, cast…) from TMDB and AniList and plays
> video **only from sources you add on purpose** — your own files, licensed partners, public-domain or
> Creative-Commons media. It does not scrape or embed pirated streams, bypass DRM or circumvent access
> controls, and every source/provider requires a written licence note in the admin.

---------------------------------------------------------------------------------------------------

## 1. Architecture

```
Browser ──► Next.js (App Router, React 19, Tailwind 4) ──► Supabase Postgres + Auth (RLS)
              │  server components, route handlers,            ▲
              │  server actions (admin)                        │ service-role (server only)
              ▼                                                │
        Redis/Upstash cache ◄── catalog read layer      Sync engine ◄── Vercel Cron / `npm run worker` / admin button
        (memory fallback)        (DB first, live API         │
                                  fallback when empty)       ├── TMDB v3 API  (movies, TV, seasons, episodes, cast, trailers)
                                                             └── AniList GraphQL (anime)
```

| Concern | Where |
|---|---|
| SQL schema, indexes, RLS, search & recommendation functions | `supabase/migrations/0001…0003` |
| TMDB / AniList clients (retry, backoff, timeouts) | `src/lib/tmdb.ts`, `anilist.ts`, `http.ts` |
| Import logic (idempotent upserts, no duplicates) | `src/lib/sync/importers.ts` |
| 9 background jobs + scheduler + run history | `src/lib/sync/jobs.ts`, `runner.ts` |
| Catalogue read-model with Redis caching | `src/lib/catalog.ts`, `cache.ts` |
| Playback source resolution | `src/lib/playback.ts` |
| Video player (HLS/MP4/embed) | `src/components/Player.tsx` |
| Auth (Supabase SSR cookies, middleware) | `src/lib/supabase/*`, `src/middleware.ts`, `src/components/AuthForm.tsx` |
| Admin dashboard | `src/app/admin/*` (+ server actions in `actions.ts`) |
| Rate limiting, validation, logging | `ratelimit.ts`, `validators.ts` (zod), `logger.ts` |

**Key design decisions**

* `movies.id` / `tv_shows.id` **are the TMDB ids** and `anime.id` is the AniList id → duplicates are impossible by construction; every import is an upsert. A `dedupe` job also catches same-IMDb-id / same-title-and-year duplicates and unpublishes the extras.
* User tables (`watchlists`, `favourites`, `ratings`, `watch_history`) reference titles by `(media_type, media_id)`, so a user can save a title before it has been imported.
* The site works from the DB, and **falls back to live TMDB/AniList calls when a list or title isn't imported yet** (and imports it on the spot if the service key is set). The catalogue is therefore never empty-looking after setup.
* Pages are cached in Redis (Upstash) with in-memory fallback; list-level caches are cleared whenever a sync refreshes lists.
* Jobs have a **time budget** (default 50 s, fits a Vercel function). A job that runs out of time is marked `partial` and re-scheduled 2 minutes later, so large imports finish across several ticks.

---------------------------------------------------------------------------------------------------

## 2. Features checklist

| Area | Status |
|---|---|
| Homepage: hero, Top 10, trending, popular, latest, upcoming, top-rated, TV, recently added, anime, genre rows, continue watching, personal recommendations | ✅ |
| Movie / TV / season / episode / anime / person pages with SEO metadata + JSON-LD | ✅ |
| Search: movies, TV, anime, people; filters (genre, year, rating, language, type, sort); pagination; typo-tolerant (trigram); live suggestions | ✅ |
| Auth: register, login, password recovery, profile, preferences (Supabase Auth) | ✅ |
| Watchlist, favourites, 1–10 ratings, viewing history, resume watching | ✅ |
| Player: play/pause, seek, volume, fullscreen, keyboard shortcuts, subtitles (WebVTT), quality (HLS levels), speed, resume, loading spinner, error recovery, alternative sources, "report broken link" | ✅ |
| Playback providers: HLS / MP4 / sandboxed embed, URL templates for licensed partners | ✅ |
| Admin: stats, popular titles, API health checks, sync status & history, schedules editor, manual run buttons, movie & TV management (import by id / hide / refresh / delete), users & admin roles, providers & sources, broken-link reports, system logs, site settings | ✅ |
| Jobs: sync trending/popular lists, discover new titles, refresh stale metadata, update ratings, new TV episodes, anime sync, check playback links, de-duplicate, daily system report | ✅ |
| Security: RLS on every table, server-only keys, zod validation, rate limiting, security headers, SSRF guard on admin URLs, admin re-checked in middleware + layout + every action | ✅ |

---------------------------------------------------------------------------------------------------

## 3. Installation (local)

Requirements: Node 20+ (tested on 22), a free Supabase project, a free TMDB account.

```bash
cd lumora
npm install
cp .env.example .env.local        # then fill it in (see below)
```

### 3.1 Get your credentials (nothing is pre-filled — I never invent keys)

| Variable | Where to get it | Cost |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | <https://supabase.com> → New project → *Project Settings → API* | Free tier (500 MB DB, 50k MAU). Pro $25/mo when you outgrow it |
| `TMDB_READ_ACCESS_TOKEN` | <https://www.themoviedb.org/settings/api> → request an API key (choose *Developer*) → copy the **API Read Access Token** | **Free for non-commercial use.** A *commercial* site needs a TMDB commercial licence — contact TMDB before monetising (see "Going commercial") |
| AniList | No key needed for public data | Free (90 req/min) |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` *(optional)* | <https://upstash.com> → Redis → REST API | Free tier 10k cmds/day; pay-as-you-go after |
| `CRON_SECRET` | Generate: `openssl rand -hex 32` | — |
| `NEXT_PUBLIC_SITE_URL` | Your public URL (`http://localhost:3000` locally) | — |

### 3.2 Create the database

In Supabase → **SQL Editor**, run these files in order (or `supabase db push` with the Supabase CLI):

1. `supabase/migrations/0001_schema.sql`
2. `supabase/migrations/0002_rls.sql`
3. `supabase/migrations/0003_seed.sql`

In Supabase → *Authentication → URL Configuration*, add `http://localhost:3000/auth/callback` and your production URL + `/auth/callback` to the redirect allow-list (needed for email confirmation and password reset).

### 3.3 Run it

```bash
npm run dev            # http://localhost:3000
```

### 3.4 Make yourself an administrator

Register in the app, then run in the Supabase SQL editor:

```sql
insert into admin_users (user_id) select id from auth.users where email = 'you@example.com';
```

An **Admin dashboard** link appears in your account menu. Further admins can be granted from *Admin → Users*.

### 3.5 Fill the catalogue (first sync)

Either press **Admin → Overview → ⟳ Manual sync**, or from a terminal (no time limit, best for the first run):

```bash
npm run sync -- all                     # trending lists, anime, discovery, episodes, ratings
npm run sync -- sync_trending           # or individual jobs
```

After this, jobs run automatically on the schedules you configure in **Admin → Sync & schedules**.

### 3.6 Try the UI without any API keys (optional)

```bash
node scripts/mock-tmdb.mjs &            # fake TMDB on :4010
TMDB_READ_ACCESS_TOKEN=mock TMDB_API_BASE=http://localhost:4010/3 \
NEXT_PUBLIC_TMDB_IMAGE_BASE=http://localhost:4010/t/p npm run dev
```

---------------------------------------------------------------------------------------------------

## 4. Automation & scheduling

Every job has an *interval* and *enabled* flag editable in the admin. A scheduler tick runs whichever jobs are due:

| Option | How | Notes |
|---|---|---|
| **Vercel Cron** | `vercel.json` calls `/api/cron/tick` daily (`0 3 * * *`) with `Authorization: Bearer $CRON_SECRET` | Vercel **Hobby** allows only daily crons; **Pro** allows every minute — change the schedule to `*/5 * * * *` |
| **External pinger** (free) | cron-job.org / GitHub Actions / any scheduler that can send a header: `curl -H "Authorization: Bearer $CRON_SECRET" https://your-site/api/cron/tick` every 5–15 min | Works on Hobby |
| **Worker process** | `npm run worker` on any always-on Node host (Railway, Fly.io, a VPS) | Checks every minute; no 60 s limit concerns |

Jobs: `sync_trending`, `discover_new`, `refresh_metadata`, `update_ratings`, `sync_episodes`, `sync_anime`, `check_links`, `dedupe`, `system_report`.
Failed API calls are retried with exponential backoff (honouring `Retry-After`); per-title failures are isolated, counted, and written to *Admin → System logs*.

---------------------------------------------------------------------------------------------------

## 5. Playback — how to add video you're allowed to stream

*Admin → Playback.*

1. **Provider** (optional grouping + licence note). A provider may have a **URL template** such as
   `https://partner.example/embed/movie/{tmdb_id}` (variables: `{tmdb_id} {season} {episode} {anilist_id}`).
   Titles then automatically get an "embed" source from that provider — use this only with a partner that has licensed you the content.
2. **Source** — attach an HLS (`.m3u8`), MP4/WebM or embed URL to a specific title/episode, with a required licence note, optional quality label and a WebVTT subtitle URL (must send CORS headers).
3. The *check_links* job probes active sources and flags dead ones; viewers can also "Report broken link". Reports show in *Admin → Broken links*.

Where to get legal content: your own productions/files on S3/R2/Bunny/Cloudflare Stream/Mux; partner/licensor feeds; public-domain archives (Internet Archive); Creative-Commons films. The seed attaches two Blender Foundation open films (CC-BY) hosted on public third-party test CDNs so the player works immediately; if those URLs ever move, the link checker will flag them — replace them with your own.

Hosting video costs (indicative): Cloudflare R2 storage ≈ $0.015/GB-month with free egress; Bunny Stream ≈ $0.005–0.01/GB delivery; Mux ≈ $0.007/min encoded + delivery. Packaging to HLS: `ffmpeg -i in.mp4 -c:v libx264 -c:a aac -hls_time 6 -hls_playlist_type vod out.m3u8`.
**DRM** (Widevine/FairPlay) for studio content needs a licensed DRM provider (e.g. BuyDRM, EZDRM, Mux DRM, ~$100s/mo) — the player is structured so it can be added, but it is not included.

---------------------------------------------------------------------------------------------------

## 6. Deployment (Vercel)

1. Push this repo to GitHub, then **Vercel → New Project → import**, set **Root Directory = `lumora`**.
2. Add all variables from `.env.example` (Production + Preview). `SUPABASE_SERVICE_ROLE_KEY`, `TMDB_READ_ACCESS_TOKEN`, `CRON_SECRET`, Redis tokens are **server secrets** — never prefix them with `NEXT_PUBLIC_`.
3. Deploy. Set `NEXT_PUBLIC_SITE_URL` to the final domain and add `https://<domain>/auth/callback` to Supabase's redirect URLs.
4. Run the first sync (admin button, or `npm run sync -- all` locally with production env vars).
5. Make sure a scheduler from §4 is active.

TMDB/AniList attribution is already in the footer (`Footer.tsx`) — keep it.

---------------------------------------------------------------------------------------------------

## 7. Testing

```bash
npm run typecheck     # TypeScript
npm test              # 55 tests, ~3 s
npm run build         # production build
```

What the tests cover (`tests/`):

* **`sql.test.ts`** — applies the *real migrations* to an in-process Postgres (PGlite) and verifies RLS (users can't read/write each other's data, anonymous can't write the catalogue, operational tables are admin-only, reports can't be forged), search ranking/filters/typo-tolerance/pagination, recommendations and the new-user trigger.
* **`sync.test.ts`** — runs the real sync jobs against a stubbed TMDB: list building, idempotency (second run creates nothing), per-title failure isolation, retry on 503, de-duplication.
* **`http`, `validators`, `util`, `tmdb-mappers`** — retry logic, input validation, SSRF guard, TMDB/AniList → DB mapping.

Manual checks: register → confirm email → add to watchlist → open `/watch/movie/10378` (Big Buck Bunny demo) → pause, reload, confirm *Resume* → report a broken link → resolve it in the admin.

---------------------------------------------------------------------------------------------------

## 8. Security notes

* All keys are read server-side; only `NEXT_PUBLIC_SUPABASE_URL/ANON_KEY` reach the browser (the anon key is designed to be public and is constrained by RLS).
* RLS is enabled on every table (`0002_rls.sql`). Admin = a row in `admin_users`; `is_admin()` is a `security definer` function. Admin access is verified in middleware, the admin layout and at the start of every server action/API route.
* Inputs validated with zod; rate limits on search, suggest, library, ratings, progress, reports (Redis-backed when configured — the in-memory fallback is per-instance only, so **configure Redis in production**).
* Embeds render in a sandboxed iframe with `referrerPolicy="no-referrer"`; admin-supplied URLs are checked against private/loopback ranges (SSRF) before the server fetches them.
* Security headers (HSTS, `nosniff`, frame/referrer/permissions policies) in `next.config.mjs`. Add a strict `Content-Security-Policy` once you know your embed/CDN hosts.

---------------------------------------------------------------------------------------------------

## 9. Known limitations (honest list)

* **Not run against live TMDB/Supabase/AniList in the authoring sandbox** (no outbound access/credentials there). Verified instead with: real migrations on Postgres (PGlite), the sync engine against a stubbed TMDB, the UI and real HLS/MP4 playback in headless Chromium, and a production build. Expect to do one live smoke-test with your keys (§3.5).
* Free tiers: Vercel Hobby functions are limited to 60 s and daily cron — hence time-budgeted, resumable jobs.
* Metadata is English by default (`sync.language` setting); multilingual titles/overviews aren't stored per-language.
* Anime episodes have no per-episode metadata (AniList doesn't provide it); sources attach by episode number.
* No DRM, no download/offline, no casting, no profiles-within-account (Netflix-style) yet.
* Subtitle files must be WebVTT served with CORS; SRT conversion isn't built in.
* "Similar titles" and recommendations use genre-affinity SQL, not ML. Good enough to launch; swap in embeddings later.

## 10. Going commercial — checklist

1. **TMDB**: commercial use requires a licence from TMDB; **AniList** restricts commercial use of its API — read both providers' current terms (and ask them) before monetising, or switch metadata providers.
2. Only stream content you hold rights to; add Terms of Service, Privacy Policy, DMCA/takedown process, cookie notice (GDPR) before launch.
3. Upgrade Supabase (daily backups, no pausing), enable Redis, add error monitoring (Sentry) and uptime alerts.
4. Add payments (Stripe) and an entitlement check in `getSources()` if you introduce paid tiers.
