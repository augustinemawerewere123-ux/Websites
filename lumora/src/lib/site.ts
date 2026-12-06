import { cached } from "@/lib/cache";
import { hasSupabase } from "@/lib/env";
import { createPublicClient } from "@/lib/supabase/public";

export interface SiteSettings { name: string; tagline: string; maintenance: boolean }

/** Public site settings (settings.key = 'public.site'), cached for a minute. Editable in Admin → Settings. */
export async function getSiteSettings(): Promise<SiteSettings> {
  const fallback: SiteSettings = { name: "Lumora", tagline: "Discover your next favourite story", maintenance: false };
  if (!hasSupabase()) return fallback;
  return cached("site:settings", 60, async () => {
    try {
      const { data } = await createPublicClient().from("settings").select("value").eq("key", "public.site").maybeSingle();
      return { ...fallback, ...((data?.value as Partial<SiteSettings>) ?? {}) };
    } catch { return fallback; }
  });
}
