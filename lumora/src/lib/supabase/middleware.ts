import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasSupabase, supabaseAnonKey, supabaseUrl } from "@/lib/env";

const PROTECTED = ["/account", "/watchlist", "/favourites", "/history", "/admin"];

/** Refreshes the auth session and gates protected routes. Admin role is re-checked server-side in the admin layout. */
export async function updateSession(request: NextRequest) {
  request.headers.set("x-pathname", request.nextUrl.pathname); // read by the root layout (maintenance mode)
  let response = NextResponse.next({ request });
  if (!hasSupabase()) return response;

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  if (!data.user && PROTECTED.some((p) => path === p || path.startsWith(p + "/"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  // Defence in depth: admin area is gated here as well as in the admin layout and every server action.
  if (data.user && (path === "/admin" || path.startsWith("/admin/"))) {
    const { data: isAdmin } = await supabase.rpc("is_admin");
    if (isAdmin !== true) return NextResponse.redirect(new URL("/?denied=admin", request.url));
  }
  return response;
}
