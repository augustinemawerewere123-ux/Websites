-- Lumora core schema. Run in the Supabase SQL editor or via `supabase db push`.
-- Keys: movies.id / tv_shows.id = TMDB id, anime.id = AniList id. This makes duplicates impossible
-- by construction. User tables reference titles by (media_type, media_id) so a title can be saved
-- before it has been imported.

create extension if not exists pg_trgm;
create extension if not exists unaccent;

-- ───────────── Profiles / admins ─────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name text,
  avatar_url text,
  preferences jsonb not null default '{"genres":[],"language":"en","autoplay":true,"adult":false}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users a where a.user_id = auth.uid());
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ───────────── Genres ─────────────
create table if not exists public.genres (
  id integer primary key,           -- TMDB genre id
  name text not null,
  slug text not null unique
);

-- ───────────── Movies ─────────────
create table if not exists public.movies (
  id bigint primary key,            -- TMDB id
  imdb_id text,
  title text not null,
  original_title text,
  tagline text,
  overview text,
  poster_path text,
  backdrop_path text,
  logo_path text,
  release_date date,
  runtime integer,
  vote_average numeric(3,1) not null default 0,
  vote_count integer not null default 0,
  popularity numeric(10,3) not null default 0,
  original_language text,
  spoken_languages text[] not null default '{}',
  status text,
  adult boolean not null default false,
  trailer_key text,                 -- YouTube key
  director text,
  published boolean not null default true,
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(original_title,'')), 'B') ||
    setweight(to_tsvector('simple', coalesce(overview,'')), 'D')
  ) stored,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists movies_search_idx on public.movies using gin (search);
create index if not exists movies_title_trgm on public.movies using gin (title gin_trgm_ops);
create index if not exists movies_release_idx on public.movies (release_date desc);
create index if not exists movies_popularity_idx on public.movies (popularity desc);
create index if not exists movies_rating_idx on public.movies (vote_average desc);
create index if not exists movies_created_idx on public.movies (created_at desc);
create index if not exists movies_imdb_idx on public.movies (imdb_id) where imdb_id is not null;
create trigger movies_touch before update on public.movies for each row execute function public.touch_updated_at();

create table if not exists public.movie_genres (
  movie_id bigint not null references public.movies(id) on delete cascade,
  genre_id integer not null references public.genres(id) on delete cascade,
  primary key (movie_id, genre_id)
);
create index if not exists movie_genres_genre_idx on public.movie_genres (genre_id);

-- ───────────── TV ─────────────
create table if not exists public.tv_shows (
  id bigint primary key,            -- TMDB id
  imdb_id text,
  name text not null,
  original_name text,
  tagline text,
  overview text,
  poster_path text,
  backdrop_path text,
  logo_path text,
  first_air_date date,
  last_air_date date,
  vote_average numeric(3,1) not null default 0,
  vote_count integer not null default 0,
  popularity numeric(10,3) not null default 0,
  original_language text,
  status text,
  number_of_seasons integer not null default 0,
  number_of_episodes integer not null default 0,
  episode_run_time integer,
  trailer_key text,
  creators text[] not null default '{}',
  networks text[] not null default '{}',
  adult boolean not null default false,
  published boolean not null default true,
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(name,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(original_name,'')), 'B') ||
    setweight(to_tsvector('simple', coalesce(overview,'')), 'D')
  ) stored,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tv_search_idx on public.tv_shows using gin (search);
create index if not exists tv_name_trgm on public.tv_shows using gin (name gin_trgm_ops);
create index if not exists tv_popularity_idx on public.tv_shows (popularity desc);
create index if not exists tv_rating_idx on public.tv_shows (vote_average desc);
create index if not exists tv_first_air_idx on public.tv_shows (first_air_date desc);
create index if not exists tv_created_idx on public.tv_shows (created_at desc);
create trigger tv_touch before update on public.tv_shows for each row execute function public.touch_updated_at();

create table if not exists public.tv_genres (
  show_id bigint not null references public.tv_shows(id) on delete cascade,
  genre_id integer not null references public.genres(id) on delete cascade,
  primary key (show_id, genre_id)
);
create index if not exists tv_genres_genre_idx on public.tv_genres (genre_id);

create table if not exists public.seasons (
  id bigint generated always as identity primary key,
  show_id bigint not null references public.tv_shows(id) on delete cascade,
  tmdb_id bigint,
  season_number integer not null,
  name text,
  overview text,
  poster_path text,
  air_date date,
  episode_count integer not null default 0,
  vote_average numeric(3,1) not null default 0,
  synced_at timestamptz not null default now(),
  unique (show_id, season_number)
);

create table if not exists public.episodes (
  id bigint generated always as identity primary key,
  show_id bigint not null references public.tv_shows(id) on delete cascade,
  tmdb_id bigint,
  season_number integer not null,
  episode_number integer not null,
  name text,
  overview text,
  still_path text,
  air_date date,
  runtime integer,
  vote_average numeric(3,1) not null default 0,
  synced_at timestamptz not null default now(),
  unique (show_id, season_number, episode_number)
);
create index if not exists episodes_air_idx on public.episodes (air_date desc);

-- ───────────── Anime (AniList) ─────────────
create table if not exists public.anime (
  id bigint primary key,            -- AniList id
  mal_id bigint,
  title_romaji text not null,
  title_english text,
  title_native text,
  description text,
  cover_image text,
  banner_image text,
  color text,
  format text,
  status text,
  season text,
  season_year integer,
  start_date date,
  episodes integer,
  duration integer,
  average_score integer,            -- 0-100
  popularity integer not null default 0,
  genres text[] not null default '{}',
  studios text[] not null default '{}',
  trailer_site text,
  trailer_id text,
  next_airing_episode integer,
  next_airing_at timestamptz,
  adult boolean not null default false,
  published boolean not null default true,
  search tsvector generated always as (
    to_tsvector('simple', coalesce(title_romaji,'') || ' ' || coalesce(title_english,'') || ' ' || coalesce(title_native,''))
  ) stored,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists anime_search_idx on public.anime using gin (search);
create index if not exists anime_title_trgm on public.anime using gin (title_romaji gin_trgm_ops);
create index if not exists anime_popularity_idx on public.anime (popularity desc);
create index if not exists anime_score_idx on public.anime (average_score desc);
create trigger anime_touch before update on public.anime for each row execute function public.touch_updated_at();

-- ───────────── People & credits ─────────────
create table if not exists public.people (
  id bigint primary key,            -- TMDB person id
  name text not null,
  profile_path text,
  known_for_department text,
  biography text,
  birthday date,
  place_of_birth text,
  popularity numeric(10,3) not null default 0,
  search tsvector generated always as (to_tsvector('simple', coalesce(name,''))) stored
);
create index if not exists people_search_idx on public.people using gin (search);
create index if not exists people_name_trgm on public.people using gin (name gin_trgm_ops);

create table if not exists public.credits (
  id bigint generated always as identity primary key,
  media_type text not null check (media_type in ('movie','tv')),
  media_id bigint not null,
  person_id bigint not null references public.people(id) on delete cascade,
  kind text not null check (kind in ('cast','crew')),
  character text,
  job text,
  sort_order integer not null default 0,
  unique (media_type, media_id, person_id, kind, job)
);
create index if not exists credits_media_idx on public.credits (media_type, media_id);
create index if not exists credits_person_idx on public.credits (person_id);

-- ───────────── Curated lists (trending, popular…) ─────────────
create table if not exists public.list_entries (
  list_key text not null,           -- trending_movies, popular_movies, top_rated_movies, upcoming_movies, now_playing, popular_tv, trending_tv, anime_trending, anime_popular …
  media_type text not null check (media_type in ('movie','tv','anime')),
  media_id bigint not null,
  rank integer not null,
  refreshed_at timestamptz not null default now(),
  primary key (list_key, media_type, media_id)
);
create index if not exists list_entries_rank_idx on public.list_entries (list_key, rank);

-- ───────────── Playback providers & sources ─────────────
create table if not exists public.providers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  kind text not null check (kind in ('hls','file','embed')),
  -- Optional template that builds a URL from ids: {tmdb_id} {season} {episode} {anilist_id}
  -- Only use with providers you are licensed/authorised to use.
  url_template text,
  media_types text[] not null default '{movie,tv,anime}',
  priority integer not null default 100,
  enabled boolean not null default true,
  license_note text,                -- why you are allowed to use this provider
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.video_sources (
  id uuid primary key default gen_random_uuid(),
  media_type text not null check (media_type in ('movie','tv','anime')),
  media_id bigint not null,
  season integer not null default 0,
  episode integer not null default 0,
  provider_id uuid references public.providers(id) on delete set null,
  label text,
  kind text not null check (kind in ('hls','file','embed')),
  url text not null,
  quality text,
  language text default 'en',
  license_note text,
  priority integer not null default 100,
  active boolean not null default true,
  status text not null default 'unknown' check (status in ('unknown','ok','broken')),
  last_checked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create index if not exists video_sources_media_idx on public.video_sources (media_type, media_id, season, episode);

create table if not exists public.subtitles (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.video_sources(id) on delete cascade,
  language text not null,
  label text not null,
  url text not null,                -- WebVTT file
  is_default boolean not null default false
);
create index if not exists subtitles_source_idx on public.subtitles (source_id);

-- ───────────── User data ─────────────
create table if not exists public.watchlists (
  user_id uuid not null references auth.users(id) on delete cascade,
  media_type text not null check (media_type in ('movie','tv','anime')),
  media_id bigint not null,
  title text not null,
  poster text,
  created_at timestamptz not null default now(),
  primary key (user_id, media_type, media_id)
);

create table if not exists public.favourites (
  user_id uuid not null references auth.users(id) on delete cascade,
  media_type text not null check (media_type in ('movie','tv','anime')),
  media_id bigint not null,
  title text not null,
  poster text,
  created_at timestamptz not null default now(),
  primary key (user_id, media_type, media_id)
);

create table if not exists public.ratings (
  user_id uuid not null references auth.users(id) on delete cascade,
  media_type text not null check (media_type in ('movie','tv','anime')),
  media_id bigint not null,
  score smallint not null check (score between 1 and 10),
  created_at timestamptz not null default now(),
  primary key (user_id, media_type, media_id)
);

create table if not exists public.watch_history (
  user_id uuid not null references auth.users(id) on delete cascade,
  media_type text not null check (media_type in ('movie','tv','anime')),
  media_id bigint not null,
  season integer not null default 0,
  episode integer not null default 0,
  title text not null,
  poster text,
  progress_seconds integer not null default 0,
  duration_seconds integer not null default 0,
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, media_type, media_id, season, episode)
);
create index if not exists watch_history_recent_idx on public.watch_history (user_id, updated_at desc);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  source_id uuid references public.video_sources(id) on delete cascade,
  media_type text,
  media_id bigint,
  reason text not null check (reason in ('broken','no_audio','wrong_title','bad_subtitles','other')),
  message text,
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists reports_status_idx on public.reports (status, created_at desc);

-- ───────────── Automation ─────────────
create table if not exists public.job_schedules (
  job_key text primary key,
  label text not null,
  description text,
  enabled boolean not null default true,
  interval_minutes integer not null default 360 check (interval_minutes >= 5),
  last_run_at timestamptz,
  next_run_at timestamptz
);

create table if not exists public.sync_jobs (
  id uuid primary key default gen_random_uuid(),
  job_key text not null,
  trigger text not null default 'schedule' check (trigger in ('schedule','manual','worker')),
  status text not null default 'running' check (status in ('running','success','partial','failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  processed integer not null default 0,
  created integer not null default 0,
  updated integer not null default 0,
  failed integer not null default 0,
  summary jsonb not null default '{}'::jsonb
);
create index if not exists sync_jobs_started_idx on public.sync_jobs (started_at desc);

create table if not exists public.system_logs (
  id bigint generated always as identity primary key,
  level text not null check (level in ('debug','info','warn','error')),
  source text not null,
  message text not null,
  context jsonb,
  created_at timestamptz not null default now()
);
create index if not exists system_logs_idx on public.system_logs (created_at desc);
create index if not exists system_logs_level_idx on public.system_logs (level, created_at desc);

create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Rate limiting (used when Redis is not configured)
create table if not exists public.rate_limits (
  bucket text primary key,
  count integer not null default 0,
  reset_at timestamptz not null
);

-- ───────────── Search & recommendation RPC functions ─────────────
-- Unified title search with filters. Returns a card-shaped row.
create or replace function public.search_titles(
  q text default null,
  kinds text[] default '{movie,tv,anime}',
  genre_id integer default null,
  year_from integer default null,
  year_to integer default null,
  min_rating numeric default null,   -- 0-10
  lang text default null,
  sort text default 'popularity',    -- popularity | rating | newest | relevance
  lim integer default 24,
  skip integer default 0
) returns table (
  media_type text, media_id bigint, title text, poster text, backdrop text,
  year integer, rating numeric, popularity numeric, overview text, total_count bigint
) language sql stable set search_path = public set pg_trgm.word_similarity_threshold = '0.4' as $$
  with m as (
    select 'movie'::text as media_type, id as media_id, movies.title, poster_path as poster, backdrop_path as backdrop,
           extract(year from release_date)::int as year, vote_average as rating, popularity, movies.overview,
           case when q is null or q = '' then 0 else
             greatest(ts_rank(search, websearch_to_tsquery('simple', q)), word_similarity(q, movies.title)) end as rel
    from movies
    where published and 'movie' = any(kinds)
      and (q is null or q = '' or search @@ websearch_to_tsquery('simple', q) or q <% movies.title or movies.title ilike '%'||q||'%')
      and (genre_id is null or exists (select 1 from movie_genres g where g.movie_id = movies.id and g.genre_id = search_titles.genre_id))
      and (year_from is null or extract(year from release_date) >= year_from)
      and (year_to is null or extract(year from release_date) <= year_to)
      and (min_rating is null or vote_average >= min_rating)
      and (lang is null or original_language = lang)
  ), t as (
    select 'tv'::text, id, tv_shows.name, poster_path, backdrop_path,
           extract(year from first_air_date)::int, vote_average, popularity, tv_shows.overview,
           case when q is null or q = '' then 0 else
             greatest(ts_rank(search, websearch_to_tsquery('simple', q)), word_similarity(q, tv_shows.name)) end
    from tv_shows
    where published and 'tv' = any(kinds)
      and (q is null or q = '' or search @@ websearch_to_tsquery('simple', q) or q <% tv_shows.name or tv_shows.name ilike '%'||q||'%')
      and (genre_id is null or exists (select 1 from tv_genres g where g.show_id = tv_shows.id and g.genre_id = search_titles.genre_id))
      and (year_from is null or extract(year from first_air_date) >= year_from)
      and (year_to is null or extract(year from first_air_date) <= year_to)
      and (min_rating is null or vote_average >= min_rating)
      and (lang is null or original_language = lang)
  ), a as (
    select 'anime'::text, id, coalesce(title_english, title_romaji), cover_image, banner_image,
           season_year, (average_score / 10.0)::numeric, popularity::numeric, description,
           case when q is null or q = '' then 0 else
             greatest(ts_rank(search, websearch_to_tsquery('simple', q)), word_similarity(q, title_romaji)) end
    from anime
    where published and 'anime' = any(kinds)
      and genre_id is null
      and (q is null or q = '' or search @@ websearch_to_tsquery('simple', q) or q <% title_romaji or title_english ilike '%'||q||'%' or title_romaji ilike '%'||q||'%')
      and (year_from is null or season_year >= year_from)
      and (year_to is null or season_year <= year_to)
      and (min_rating is null or average_score / 10.0 >= min_rating)
      and (lang is null or lang = 'ja')
  ), u as (
    select * from m union all select * from t union all select * from a
  )
  select media_type, media_id, title, poster, backdrop, year, rating, popularity, overview,
         count(*) over () as total_count
  from u
  order by
    case when sort = 'relevance' then rel end desc nulls last,
    case when sort = 'rating' then rating end desc nulls last,
    case when sort = 'newest' then year end desc nulls last,
    popularity desc
  limit lim offset skip;
$$;

-- Personal recommendations: titles sharing genres with the user's favourites/high ratings/history.
create or replace function public.recommend_for_user(uid uuid, lim integer default 20)
returns table (media_type text, media_id bigint, title text, poster text, rating numeric, score numeric)
language sql stable security definer set search_path = public as $$
  with seen as (
    select media_type, media_id from watchlists where user_id = uid
    union select media_type, media_id from favourites where user_id = uid
    union select media_type, media_id from watch_history where user_id = uid
  ), liked as (
    select media_id as id from favourites where user_id = uid and media_type = 'movie'
    union select media_id from ratings where user_id = uid and media_type = 'movie' and score >= 7
    union select media_id from watch_history where user_id = uid and media_type = 'movie'
  ), gw as (
    select mg.genre_id, count(*)::numeric as w
    from liked l join movie_genres mg on mg.movie_id = l.id group by mg.genre_id
  ), pref as (
    select (jsonb_array_elements_text(coalesce((select preferences->'genres' from profiles where id = uid), '[]'::jsonb)))::int as genre_id, 2::numeric as w
  ), weights as (
    select genre_id, sum(w) as w from (select * from gw union all select * from pref) x group by genre_id
  )
  select 'movie'::text, m.id, m.title, m.poster_path, m.vote_average,
         (sum(w.w) * (m.vote_average / 10.0) + m.popularity / 1000.0) as score
  from movies m
  join movie_genres mg on mg.movie_id = m.id
  join weights w on w.genre_id = mg.genre_id
  where m.published and m.vote_count > 100
    and not exists (select 1 from seen s where s.media_type = 'movie' and s.media_id = m.id)
  group by m.id
  order by score desc
  limit lim;
$$;
-- Row Level Security. Public catalog is readable by everyone; user data only by its owner;
-- everything operational (jobs, logs, settings, admin_users) only by admins.
-- The service_role key (server-side only) bypasses RLS and is used by sync jobs.

-- ── catalog tables: public read, admin write ──
do $$
declare t text;
begin
  foreach t in array array['genres','movies','movie_genres','tv_shows','tv_genres','seasons','episodes',
                           'anime','people','credits','list_entries']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%1$s public read" on public.%1$I', t);
    execute format('create policy "%1$s public read" on public.%1$I for select using (true)', t);
    execute format('drop policy if exists "%1$s admin write" on public.%1$I', t);
    execute format('create policy "%1$s admin write" on public.%1$I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- Unpublished titles are hidden from the public
drop policy if exists "movies public read" on public.movies;
create policy "movies public read" on public.movies for select using (published or public.is_admin());
drop policy if exists "tv_shows public read" on public.tv_shows;
create policy "tv_shows public read" on public.tv_shows for select using (published or public.is_admin());
drop policy if exists "anime public read" on public.anime;
create policy "anime public read" on public.anime for select using (published or public.is_admin());

-- ── profiles ──
alter table public.profiles enable row level security;
drop policy if exists "profiles self read" on public.profiles;
create policy "profiles self read" on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists "profiles self update" on public.profiles;
create policy "profiles self update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "profiles self insert" on public.profiles;
create policy "profiles self insert" on public.profiles for insert with check (id = auth.uid());
drop policy if exists "profiles admin all" on public.profiles;
create policy "profiles admin all" on public.profiles for all using (public.is_admin()) with check (public.is_admin());

-- ── admin_users: only admins can see; changes go through service role ──
alter table public.admin_users enable row level security;
drop policy if exists "admin_users admin read" on public.admin_users;
create policy "admin_users admin read" on public.admin_users for select using (public.is_admin() or user_id = auth.uid());

-- ── per-user tables ──
do $$
declare t text;
begin
  foreach t in array array['watchlists','favourites','ratings','watch_history']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%1$s owner" on public.%1$I', t);
    execute format('create policy "%1$s owner" on public.%1$I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('drop policy if exists "%1$s admin read" on public.%1$I', t);
    execute format('create policy "%1$s admin read" on public.%1$I for select using (public.is_admin())', t);
  end loop;
end $$;

-- ── playback ──
alter table public.providers enable row level security;
drop policy if exists "providers public read enabled" on public.providers;
create policy "providers public read enabled" on public.providers for select using (enabled or public.is_admin());
drop policy if exists "providers admin write" on public.providers;
create policy "providers admin write" on public.providers for all using (public.is_admin()) with check (public.is_admin());

alter table public.video_sources enable row level security;
drop policy if exists "video_sources public read active" on public.video_sources;
create policy "video_sources public read active" on public.video_sources for select using (active or public.is_admin());
drop policy if exists "video_sources admin write" on public.video_sources;
create policy "video_sources admin write" on public.video_sources for all using (public.is_admin()) with check (public.is_admin());

alter table public.subtitles enable row level security;
drop policy if exists "subtitles public read" on public.subtitles;
create policy "subtitles public read" on public.subtitles for select using (true);
drop policy if exists "subtitles admin write" on public.subtitles;
create policy "subtitles admin write" on public.subtitles for all using (public.is_admin()) with check (public.is_admin());

-- ── reports: anyone signed in may file one; admins manage ──
alter table public.reports enable row level security;
drop policy if exists "reports insert" on public.reports;
create policy "reports insert" on public.reports for insert with check (auth.uid() is not null and user_id = auth.uid());
drop policy if exists "reports own read" on public.reports;
create policy "reports own read" on public.reports for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "reports admin write" on public.reports;
create policy "reports admin write" on public.reports for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "reports admin delete" on public.reports;
create policy "reports admin delete" on public.reports for delete using (public.is_admin());

-- ── operational tables: admins only ──
do $$
declare t text;
begin
  foreach t in array array['job_schedules','sync_jobs','system_logs','rate_limits']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%1$s admin" on public.%1$I', t);
    execute format('create policy "%1$s admin" on public.%1$I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- settings: public keys (prefixed "public.") are readable by everyone, rest by admins
alter table public.settings enable row level security;
drop policy if exists "settings public read" on public.settings;
create policy "settings public read" on public.settings for select using (key like 'public.%' or public.is_admin());
drop policy if exists "settings admin write" on public.settings;
create policy "settings admin write" on public.settings for all using (public.is_admin()) with check (public.is_admin());

-- Lock RPCs: recommend_for_user is security definer, so restrict to the caller's own uid
create or replace function public.my_recommendations(lim integer default 20)
returns table (media_type text, media_id bigint, title text, poster text, rating numeric, score numeric)
language sql stable security definer set search_path = public as $$
  select * from public.recommend_for_user(auth.uid(), lim) where auth.uid() is not null;
$$;
revoke execute on function public.recommend_for_user(uuid, integer) from public, anon, authenticated;
grant execute on function public.my_recommendations(integer) to authenticated;
-- Bootstrap data. Genres are also refreshed from TMDB by the sync system.
insert into public.genres (id, name, slug) values
 (28,'Action','action'),(12,'Adventure','adventure'),(16,'Animation','animation'),(35,'Comedy','comedy'),
 (80,'Crime','crime'),(99,'Documentary','documentary'),(18,'Drama','drama'),(10751,'Family','family'),
 (14,'Fantasy','fantasy'),(36,'History','history'),(27,'Horror','horror'),(10402,'Music','music'),
 (9648,'Mystery','mystery'),(10749,'Romance','romance'),(878,'Science Fiction','science-fiction'),
 (10770,'TV Movie','tv-movie'),(53,'Thriller','thriller'),(10752,'War','war'),(37,'Western','western'),
 (10759,'Action & Adventure','action-adventure'),(10762,'Kids','kids'),(10763,'News','news'),
 (10764,'Reality','reality'),(10765,'Sci-Fi & Fantasy','sci-fi-fantasy'),(10766,'Soap','soap'),
 (10767,'Talk','talk'),(10768,'War & Politics','war-politics')
on conflict (id) do nothing;

insert into public.job_schedules (job_key, label, description, interval_minutes) values
 ('sync_trending','Refresh trending & popular lists','Trending, popular, top-rated, upcoming and now-playing lists from TMDB; imports any titles not yet saved.',360),
 ('discover_new','Discover new titles','Finds newly released/announced movies and TV shows and imports their metadata.',720),
 ('refresh_metadata','Refresh stale metadata','Re-fetches the oldest records (posters, descriptions, cast, trailers).',1440),
 ('update_ratings','Update ratings','Refreshes vote averages and popularity for the most visible titles.',720),
 ('sync_episodes','Discover new TV episodes','Updates seasons and episodes for airing shows.',360),
 ('sync_anime','Sync anime (AniList)','Imports trending, popular and currently airing anime.',360),
 ('check_links','Check playback links','Probes active video sources and flags broken ones.',720),
 ('dedupe','Clean up duplicates','Detects duplicate titles (same IMDb id or title+year) and unpublishes extras.',1440),
 ('system_report','Generate system report','Writes a daily health summary to the system log.',1440)
on conflict (job_key) do nothing;

insert into public.settings (key, value) values
 ('public.site', '{"name":"Lumora","tagline":"Discover your next favourite story","maintenance":false}'),
 ('sync.limits', '{"pagesPerList":3,"discoverPages":3,"refreshBatch":40,"episodeBatch":15,"timeBudgetMs":50000}'),
 ('sync.language', '"en-US"')
on conflict (key) do nothing;

-- Demo provider: openly licensed Blender Foundation films (CC-BY) so the player works out of the box.
insert into public.providers (name, slug, kind, priority, license_note) values
 ('Open Movies (Blender Foundation)','open-movies','hls',10,'Blender Foundation open movies, licensed CC-BY 3.0. Safe for demos.')
on conflict (slug) do nothing;

-- Titles are normally imported by the sync system. These three rows make the demo sources attachable
-- immediately; the sync overwrites them with full TMDB metadata.
insert into public.movies (id, title, overview, release_date, published) values
 (10378,'Big Buck Bunny','A large and lovable rabbit deals with three tiny bullies.','2008-04-10',true),
 (45745,'Sintel','A lonely young woman, Sintel, helps and befriends a dragon.','2010-09-27',true)
on conflict (id) do nothing;

insert into public.video_sources (media_type, media_id, provider_id, label, kind, url, quality, license_note, priority)
select 'movie', 10378, p.id, 'Open Movies HLS', 'hls', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', 'Auto',
       '© Blender Foundation | CC-BY 3.0', 10
from public.providers p where p.slug = 'open-movies'
and not exists (select 1 from public.video_sources v where v.media_type='movie' and v.media_id=10378);

insert into public.video_sources (media_type, media_id, provider_id, label, kind, url, quality, license_note, priority)
select 'movie', 45745, p.id, 'Open Movies HLS', 'hls', 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8', 'Auto',
       '© Blender Foundation | CC-BY 3.0', 10
from public.providers p where p.slug = 'open-movies'
and not exists (select 1 from public.video_sources v where v.media_type='movie' and v.media_id=45745);
