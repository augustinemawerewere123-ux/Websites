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
