// Central place for configuration. Server-only values are never read in client components.
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const siteName = process.env.NEXT_PUBLIC_SITE_NAME ?? "Lumora";

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const hasSupabase = () => Boolean(supabaseUrl && supabaseAnonKey);
export const hasServiceRole = () => Boolean(supabaseUrl && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const hasTmdb = () => Boolean(process.env.TMDB_READ_ACCESS_TOKEN || process.env.TMDB_API_KEY);
export const hasRedis = () => Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

export function serverEnv() {
  return {
    serviceRole: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    tmdbToken: process.env.TMDB_READ_ACCESS_TOKEN ?? "",
    tmdbKey: process.env.TMDB_API_KEY ?? "",
    redisUrl: process.env.UPSTASH_REDIS_REST_URL ?? "",
    redisToken: process.env.UPSTASH_REDIS_REST_TOKEN ?? "",
    cronSecret: process.env.CRON_SECRET ?? "",
  };
}
