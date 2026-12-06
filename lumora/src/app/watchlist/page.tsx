import type { Metadata } from "next";
import LibraryGrid from "@/components/LibraryGrid";
import { requireUser } from "@/lib/auth";
import { getLibrary } from "@/lib/user";
export const metadata: Metadata = { title: "My watchlist", robots: { index: false } };
export default async function Page() {
  const user = await requireUser("/watchlist");
  return <LibraryGrid title="My watchlist" items={await getLibrary("watchlists", user.id)} empty="Add movies and series with the ＋ Watchlist button and they'll wait for you here." />;
}
