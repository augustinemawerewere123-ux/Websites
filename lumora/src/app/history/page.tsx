import type { Metadata } from "next";
import LibraryGrid from "@/components/LibraryGrid";
import { requireUser } from "@/lib/auth";
import { getHistory } from "@/lib/user";
export const metadata: Metadata = { title: "Viewing history", robots: { index: false } };
export default async function Page() {
  const user = await requireUser("/history");
  return <LibraryGrid title="Viewing history" items={await getHistory(user.id)} empty="Things you watch are tracked here so you can resume any time." />;
}
