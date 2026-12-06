import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { serverEnv, supabaseUrl } from "@/lib/env";

let client: SupabaseClient | null = null;

/** Service-role client: BYPASSES RLS. Server-only. Used by sync jobs and admin actions. */
export function createAdminClient(): SupabaseClient {
  if (!client) {
    const { serviceRole } = serverEnv();
    if (!supabaseUrl || !serviceRole) throw new Error("SUPABASE_SERVICE_ROLE_KEY / NEXT_PUBLIC_SUPABASE_URL not configured");
    client = createClient(supabaseUrl, serviceRole, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}
