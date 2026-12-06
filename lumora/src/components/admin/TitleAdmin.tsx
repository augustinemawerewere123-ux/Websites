import Link from "next/link";
import { deleteTitle, importByTmdbId, refreshTitle, setPublished } from "@/app/admin/actions";
import ActionForm from "./ActionForm";

export interface TitleRow { id: number; title: string; date: string | null; rating: number; popularity: number; published: boolean; synced_at: string }

export default function TitleAdmin({ heading, kind, table, rows, q, total }: { heading: string; kind: "movie" | "tv"; table: "movies" | "tv_shows"; rows: TitleRow[]; q: string; total: number }) {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-bold">{heading} <span className="text-lg font-normal text-muted">({total.toLocaleString()})</span></h1>
      <div className="grid gap-4 md:grid-cols-2">
        <form className="flex gap-2" role="search"><input name="q" defaultValue={q} placeholder={`Search ${heading.toLowerCase()}…`} className="input" aria-label="Search" /><button className="btn btn-ghost">Search</button></form>
        <ActionForm action={importByTmdbId} className="flex flex-wrap items-center gap-2" submit="Import" pendingLabel="Importing…">
          <input type="hidden" name="kind" value={kind} /><input name="id" type="number" min={1} required placeholder="TMDB id (e.g. 603)" className="input !w-48" aria-label="TMDB id" />
        </ActionForm>
      </div>
      <div className="table-wrap"><table>
        <thead><tr><th>Title</th><th>{kind === "movie" ? "Release" : "First aired"}</th><th>Rating</th><th>Popularity</th><th>Synced</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><Link href={`/${kind}/${r.id}`} className="font-medium hover:text-accent-2">{r.title}</Link><span className="ml-2 text-xs text-muted">#{r.id}</span></td>
              <td className="text-muted">{r.date ?? "—"}</td><td>★ {r.rating}</td><td className="tabular-nums">{Math.round(r.popularity)}</td>
              <td className="whitespace-nowrap text-xs text-muted">{new Date(r.synced_at).toLocaleDateString("en-GB")}</td>
              <td>{r.published ? <span className="text-emerald-400">Live</span> : <span className="text-amber-400">Hidden</span>}</td>
              <td><div className="flex gap-1">
                <form action={setPublished}><input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={r.id} /><input type="hidden" name="published" value={String(!r.published)} /><button className="btn btn-ghost !px-3 !py-1 text-xs">{r.published ? "Hide" : "Publish"}</button></form>
                <form action={refreshTitle}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={r.id} /><button className="btn btn-ghost !px-3 !py-1 text-xs">Refresh</button></form>
                <form action={deleteTitle}><input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={r.id} /><button className="btn btn-ghost !px-3 !py-1 text-xs !text-red-300" title="Deletes from the catalogue; it can be re-imported">Delete</button></form>
              </div></td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={7} className="text-muted">Nothing found.</td></tr>}
        </tbody>
      </table></div>
    </div>
  );
}
