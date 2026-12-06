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
