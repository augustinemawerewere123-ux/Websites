import type { Metadata } from "next";
import LibraryGrid from "@/components/LibraryGrid";
import { requireUser } from "@/lib/auth";
import { getLibrary } from "@/lib/user";
export const metadata: Metadata = { title: "Favourites", robots: { index: false } };
export default async function Page() {
  const user = await requireUser("/favourites");
  return <LibraryGrid title="Favourites" items={await getLibrary("favourites", user.id)} empty="Tap ♡ Favourite on any title to keep it close." />;
}
