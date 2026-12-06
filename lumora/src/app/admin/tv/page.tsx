import TitleAdmin from "@/components/admin/TitleAdmin";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").replace(/[%,()]/g, " ").trim().slice(0, 80);
  let query = createAdminClient().from("tv_shows").select("id,name,first_air_date,vote_average,popularity,published,synced_at", { count: "exact" }).order("popularity", { ascending: false }).limit(50);
  if (q) query = query.ilike("name", `%${q}%`);
  const { data, count } = await query;
  const rows = (data ?? []).map((r: any) => ({ id: r.id, title: r.name, date: r.first_air_date, rating: Number(r.vote_average), popularity: Number(r.popularity), published: r.published, synced_at: r.synced_at }));
  return <TitleAdmin heading="TV shows" kind="tv" table="tv_shows" rows={rows} q={q} total={count ?? 0} />;
}
