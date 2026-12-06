import { fetchWithRetry, type RetryOptions } from "@/lib/http";

/** Fail fast on user-facing paths; sync jobs use the patient defaults. */
export const FAST: RetryOptions = { retries: 1, timeoutMs: 5000, baseDelayMs: 300 };

/** AniList GraphQL client (public data needs no key). https://anilist.gitbook.io/anilist-apiv2-docs/ */
const ENDPOINT = "https://graphql.anilist.co";

export async function anilist<T = any>(query: string, variables: Record<string, unknown> = {}, opts: RetryOptions = { retries: 3, baseDelayMs: 1000 }): Promise<T> {
  const res = await fetchWithRetry(
    ENDPOINT,
    { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables }) },
    opts,
  );
  const json = await res.json();
  if (json.errors?.length) throw new Error(`AniList: ${json.errors[0].message}`);
  return json.data as T;
}

const MEDIA_FIELDS = `
  id idMal title { romaji english native } description(asHtml: false) coverImage { extraLarge large color }
  bannerImage format status season seasonYear startDate { year month day } episodes duration averageScore popularity
  genres studios(isMain: true) { nodes { name } } trailer { id site } isAdult
  nextAiringEpisode { episode airingAt }
`;

export type AnimeSort = "TRENDING_DESC" | "POPULARITY_DESC" | "SCORE_DESC";

export async function animePage(page: number, perPage: number, sort: AnimeSort, status?: "RELEASING", opts?: RetryOptions) {
  const data = await anilist<{ Page: { media: any[]; pageInfo: { hasNextPage: boolean } } }>(
    `query($page:Int,$perPage:Int,$sort:[MediaSort],$status:MediaStatus){
       Page(page:$page,perPage:$perPage){ pageInfo{hasNextPage} media(type:ANIME,sort:$sort,status:$status,isAdult:false){ ${MEDIA_FIELDS} } } }`,
    { page, perPage, sort: [sort], status },
    opts,
  );
  return data.Page;
}

export async function animeById(id: number, opts?: RetryOptions) {
  const data = await anilist<{ Media: any }>(`query($id:Int){ Media(id:$id,type:ANIME){ ${MEDIA_FIELDS} } }`, { id }, opts);
  return data.Media;
}

export async function animeSearch(search: string, perPage = 12) {
  const data = await anilist<{ Page: { media: any[] } }>(
    `query($s:String,$perPage:Int){ Page(page:1,perPage:$perPage){ media(type:ANIME,search:$s,isAdult:false,sort:POPULARITY_DESC){ ${MEDIA_FIELDS} } } }`,
    { s: search, perPage },
    FAST,
  );
  return data.Page.media;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function mapAnime(m: any) {
  const sd = m.startDate;
  return {
    id: m.id as number,
    mal_id: m.idMal ?? null,
    title_romaji: m.title?.romaji ?? m.title?.english ?? "Untitled",
    title_english: m.title?.english ?? null,
    title_native: m.title?.native ?? null,
    description: m.description ?? null,
    cover_image: m.coverImage?.extraLarge ?? m.coverImage?.large ?? null,
    banner_image: m.bannerImage ?? null,
    color: m.coverImage?.color ?? null,
    format: m.format ?? null,
    status: m.status ?? null,
    season: m.season ?? null,
    season_year: m.seasonYear ?? sd?.year ?? null,
    start_date: sd?.year ? `${sd.year}-${pad(sd.month ?? 1)}-${pad(sd.day ?? 1)}` : null,
    episodes: m.episodes ?? null,
    duration: m.duration ?? null,
    average_score: m.averageScore ?? null,
    popularity: m.popularity ?? 0,
    genres: m.genres ?? [],
    studios: (m.studios?.nodes ?? []).map((s: any) => s.name),
    trailer_site: m.trailer?.site ?? null,
    trailer_id: m.trailer?.id ?? null,
    next_airing_episode: m.nextAiringEpisode?.episode ?? null,
    next_airing_at: m.nextAiringEpisode?.airingAt ? new Date(m.nextAiringEpisode.airingAt * 1000).toISOString() : null,
    adult: !!m.isAdult,
    synced_at: new Date().toISOString(),
  };
}
