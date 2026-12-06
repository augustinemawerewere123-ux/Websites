import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "@/lib/env";

let client: SupabaseClient | null = null;

/** Cookie-less anon client for reading the public catalog (cacheable, no per-user state). */
export function createPublicClient(): SupabaseClient {
  if (!client) client = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false } });
  return client;
}
