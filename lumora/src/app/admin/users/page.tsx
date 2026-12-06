import { createAdminClient } from "@/lib/supabase/admin";
import { getUser } from "@/lib/auth";
import { deleteUser, setAdminRole } from "../actions";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const db = createAdminClient();
  const me = await getUser();
  const [{ data: list }, { data: admins }, { data: profiles }] = await Promise.all([
    db.auth.admin.listUsers({ page, perPage: 50 }),
    db.from("admin_users").select("user_id"),
    db.from("profiles").select("id,display_name,username"),
  ]);
  const adminSet = new Set((admins ?? []).map((a: any) => a.user_id));
  const prof = new Map((profiles ?? []).map((p: any) => [p.id, p]));
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-bold">Users</h1>
      <div className="table-wrap"><table>
        <thead><tr><th>User</th><th>Email</th><th>Joined</th><th>Last sign-in</th><th>Role</th><th>Actions</th></tr></thead>
        <tbody>
          {(list?.users ?? []).map((u) => {
            const isAdm = adminSet.has(u.id), self = u.id === me?.id;
            return (
              <tr key={u.id}>
                <td className="font-medium">{prof.get(u.id)?.display_name ?? "—"}</td><td className="text-muted">{u.email}{!u.email_confirmed_at && <span className="ml-2 text-xs text-amber-400">unconfirmed</span>}</td>
                <td className="whitespace-nowrap text-muted">{new Date(u.created_at).toLocaleDateString("en-GB")}</td>
                <td className="whitespace-nowrap text-muted">{u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleDateString("en-GB") : "never"}</td>
                <td>{isAdm ? <span className="rounded-full bg-accent/20 px-2 py-0.5 text-xs text-accent-2">Admin</span> : "User"}</td>
                <td><div className="flex gap-1">
                  {!self && <form action={setAdminRole}><input type="hidden" name="user_id" value={u.id} /><input type="hidden" name="make" value={String(!isAdm)} /><button className="btn btn-ghost !px-3 !py-1 text-xs">{isAdm ? "Revoke admin" : "Make admin"}</button></form>}
                  {!self && <form action={deleteUser}><input type="hidden" name="user_id" value={u.id} /><button className="btn btn-ghost !px-3 !py-1 text-xs !text-red-300">Delete</button></form>}
                </div></td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      <p className="text-xs text-muted">To create the very first admin, run: <code>insert into admin_users (user_id) select id from auth.users where email = &apos;you@example.com&apos;;</code></p>
    </div>
  );
}
