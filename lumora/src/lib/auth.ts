import { redirect } from "next/navigation";
import { hasSupabase } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export async function getUser() {
  if (!hasSupabase()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export async function isAdmin(): Promise<boolean> {
  const user = await getUser();
  if (!user) return false;
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_admin");
  return data === true;
}

export async function requireUser(next = "/") {
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** For server components / server actions. Re-verifies admin role against the database on every call. */
export async function requireAdmin() {
  const user = await requireUser("/admin");
  if (!(await isAdmin())) redirect("/?denied=admin");
  return user;
}

/** For API routes: returns null instead of redirecting. */
export async function adminOrNull() {
  const user = await getUser();
  return user && (await isAdmin()) ? user : null;
}
