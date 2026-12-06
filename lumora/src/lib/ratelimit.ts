import { hasRedis, serverEnv } from "@/lib/env";

/** Fixed-window rate limiter. Redis INCR/EXPIRE when available, else per-instance memory. */
const buckets = new Map<string, { count: number; reset: number }>();

export interface Limit {
  ok: boolean;
  remaining: number;
  resetIn: number;
}

export async function rateLimit(key: string, max: number, windowSeconds: number): Promise<Limit> {
  if (hasRedis()) {
    try {
      const { redisUrl, redisToken } = serverEnv();
      const res = await fetch(`${redisUrl}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
        body: JSON.stringify([["INCR", `rl:${key}`], ["EXPIRE", `rl:${key}`, windowSeconds, "NX"], ["TTL", `rl:${key}`]]),
        cache: "no-store",
      });
      const out = (await res.json()) as { result: number }[];
      const count = out[0].result;
      return { ok: count <= max, remaining: Math.max(0, max - count), resetIn: out[2].result };
    } catch {
      /* fall back to memory */
    }
  }
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset < now) {
    b = { count: 0, reset: now + windowSeconds * 1000 };
    buckets.set(key, b);
    if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  }
  b.count++;
  return { ok: b.count <= max, remaining: Math.max(0, max - b.count), resetIn: Math.ceil((b.reset - now) / 1000) };
}

export function clientIp(req: Request): string {
  const h = req.headers;
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
