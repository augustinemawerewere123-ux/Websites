import { hasRedis, serverEnv } from "@/lib/env";

/**
 * Two-tier cache: Upstash Redis (REST, works on serverless) when configured, otherwise
 * per-instance memory. Values are JSON. Always degrades gracefully: a cache failure never breaks a page.
 */
const mem = new Map<string, { v: string; exp: number }>();
const inflight = new Map<string, Promise<unknown>>();

async function redis(cmd: (string | number)[]): Promise<unknown> {
  const { redisUrl, redisToken } = serverEnv();
  const res = await fetch(redisUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  return (await res.json()).result;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    if (hasRedis()) {
      const raw = (await redis(["GET", key])) as string | null;
      return raw ? (JSON.parse(raw) as T) : null;
    }
  } catch {
    /* fall through to memory */
  }
  const hit = mem.get(key);
  if (hit && hit.exp > Date.now()) return JSON.parse(hit.v) as T;
  if (hit) mem.delete(key);
  return null;
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const raw = JSON.stringify(value);
  mem.set(key, { v: raw, exp: Date.now() + ttlSeconds * 1000 });
  if (mem.size > 500) mem.delete(mem.keys().next().value as string);
  if (hasRedis()) {
    try {
      await redis(["SET", key, raw, "EX", ttlSeconds]);
    } catch {
      /* memory copy is enough */
    }
  }
}

export async function cacheDelete(prefix: string): Promise<void> {
  for (const k of mem.keys()) if (k.startsWith(prefix)) mem.delete(k);
  if (hasRedis()) {
    try {
      let cursor = "0";
      do {
        const [next, keys] = (await redis(["SCAN", cursor, "MATCH", `${prefix}*`, "COUNT", 200])) as [string, string[]];
        cursor = next;
        if (keys.length) await redis(["DEL", ...keys]);
      } while (cursor !== "0");
    } catch {
      /* ignore */
    }
  }
}

/** Read-through cache with in-flight de-duplication (prevents stampedes). */
export async function cached<T>(key: string, ttlSeconds: number, loader: () => Promise<T>, shouldCache: (v: T) => boolean = () => true): Promise<T> {
  const hit = await cacheGet<T>(key);
  if (hit !== null) return hit;
  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const p = loader()
    .then(async (v) => {
      if (v !== undefined && v !== null && shouldCache(v)) await cacheSet(key, v, ttlSeconds);
      return v;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
