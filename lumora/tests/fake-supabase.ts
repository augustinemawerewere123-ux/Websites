/** Minimal in-memory stand-in for the supabase-js query builder (only what the sync code uses). */
type Row = Record<string, any>;
const PK: Record<string, string[]> = { list_entries: ["list_key", "media_type", "media_id"], seasons: ["show_id", "season_number"], episodes: ["show_id", "season_number", "episode_number"], job_schedules: ["job_key"], settings: ["key"] };

export function createFakeDb() {
  const tables: Record<string, Row[]> = {};
  let seq = 1;
  const t = (n: string) => (tables[n] ??= []);

  class Q implements PromiseLike<{ data: any; error: any; count?: number }> {
    private op: "select" | "insert" | "upsert" | "delete" | "update" = "select";
    private payload: any; private conflict?: string; private filters: ((r: Row) => boolean)[] = []; private lim?: number; private single_ = false; private maybe = false; private wantRows = false;
    constructor(private table: string) {}
    select() { this.wantRows = true; return this; }
    insert(rows: Row | Row[]) { this.op = "insert"; this.payload = rows; return this; }
    upsert(rows: Row | Row[], o?: { onConflict?: string }) { this.op = "upsert"; this.payload = rows; this.conflict = o?.onConflict; return this; }
    delete() { this.op = "delete"; return this; }
    update(v: Row) { this.op = "update"; this.payload = v; return this; }
    eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this; }
    neq(c: string, v: any) { this.filters.push((r) => r[c] !== v); return this; }
    in(c: string, v: any[]) { this.filters.push((r) => v.includes(r[c])); return this; }
    lt(c: string, v: any) { this.filters.push((r) => r[c] < v); return this; }
    lte(c: string, v: any) { this.filters.push((r) => r[c] <= v); return this; }
    gt(c: string, v: any) { this.filters.push((r) => r[c] > v); return this; }
    or() { return this; } order() { return this; } not() { return this; } range() { return this; }
    limit(n: number) { this.lim = n; return this; }
    single() { this.single_ = true; return this; }
    maybeSingle() { this.maybe = true; return this; }
    private run() {
      const rows = t(this.table);
      const match = (r: Row) => this.filters.every((f) => f(r));
      let out: Row[] = [];
      if (this.op === "insert") {
        out = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((r: Row) => ({ id: r.id ?? `id${seq++}`, ...r }));
        rows.push(...out);
      } else if (this.op === "upsert") {
        const keys = this.conflict?.split(",") ?? PK[this.table] ?? ["id"];
        for (const r of Array.isArray(this.payload) ? this.payload : [this.payload]) {
          const ex = rows.find((x) => keys.every((k) => x[k] === r[k]));
          if (ex) Object.assign(ex, r); else rows.push({ ...r });
          out.push(ex ?? r);
        }
      } else if (this.op === "delete") {
        const keep = rows.filter((r) => !match(r)); out = rows.filter(match); tables[this.table] = keep;
      } else if (this.op === "update") {
        out = rows.filter(match); out.forEach((r) => Object.assign(r, this.payload));
      } else out = rows.filter(match);
      if (this.lim) out = out.slice(0, this.lim);
      if (this.single_ || this.maybe) return { data: out[0] ?? null, error: this.single_ && !out[0] ? { message: "no rows" } : null };
      return { data: this.wantRows || this.op === "select" ? out : null, error: null, count: out.length };
    }
    then<A, B>(ok?: (v: any) => A | PromiseLike<A>, err?: (e: any) => B | PromiseLike<B>) { return Promise.resolve(this.run()).then(ok, err); }
  }
  return { from: (n: string) => new Q(n), tables, rpc: async () => ({ data: null, error: null }) };
}
