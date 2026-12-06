import { getUser, isAdmin } from "@/lib/auth";
import HeaderClient from "./HeaderClient";

export default async function Header() {
  const user = await getUser();
  const admin = user ? await isAdmin() : false;
  return <HeaderClient user={user ? { email: user.email ?? "", name: (user.user_metadata?.display_name as string) ?? user.email?.split("@")[0] ?? "Account" } : null} admin={admin} />;
}
