import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getGenres } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Profile & settings", robots: { index: false } };

const schema = z.object({
  display_name: z.string().trim().min(1).max(40),
  username: z.string().trim().regex(/^[a-zA-Z0-9_]{3,24}$/, "Username: 3–24 letters, numbers or _").or(z.literal("")),
  language: z.string().max(5),
});

async function save(formData: FormData) {
  "use server";
  const user = await requireUser("/account");
  const parsed = schema.safeParse({ display_name: formData.get("display_name"), username: formData.get("username") ?? "", language: formData.get("language") ?? "en" });
  if (!parsed.success) return;
  const genres = formData.getAll("genres").map(Number).filter((n) => Number.isInteger(n));
  const supabase = await createClient();
  await supabase.from("profiles").update({
    display_name: parsed.data.display_name, username: parsed.data.username || null,
    preferences: { genres, language: parsed.data.language, autoplay: formData.get("autoplay") === "on", adult: false },
  }).eq("id", user.id);
  revalidatePath("/account");
}

export default async function Account() {
  const user = await requireUser("/account");
  const supabase = await createClient();
  const [{ data: profile }, genres] = await Promise.all([supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(), getGenres()]);
  const prefs = (profile?.preferences ?? {}) as { genres?: number[]; language?: string; autoplay?: boolean };
  return (
    <div className="mx-auto max-w-2xl px-4 pt-24 sm:px-8">
      <h1 className="font-display text-3xl font-bold">Profile &amp; settings</h1>
      <p className="mt-1 text-sm text-muted">{user.email}</p>
      <form action={save} className="mt-8 space-y-6">
        <label className="block"><span className="label">Display name</span><input name="display_name" className="input" defaultValue={profile?.display_name ?? ""} required maxLength={40} /></label>
        <label className="block"><span className="label">Username (optional)</span><input name="username" className="input" defaultValue={profile?.username ?? ""} pattern="[a-zA-Z0-9_]{3,24}" /></label>
        <label className="block"><span className="label">Preferred language</span>
          <select name="language" className="input" defaultValue={prefs.language ?? "en"}>{[["en", "English"], ["fr", "Français"], ["es", "Español"], ["de", "Deutsch"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <fieldset><legend className="label">Favourite genres (used for recommendations)</legend>
          <div className="flex flex-wrap gap-2">{genres.filter((g) => g.id < 10000).map((g) => (
            <label key={g.id} className="cursor-pointer"><input type="checkbox" name="genres" value={g.id} defaultChecked={prefs.genres?.includes(g.id)} className="peer sr-only" /><span className="inline-block rounded-full border border-line px-3 py-1.5 text-sm text-gray-300 peer-checked:border-accent peer-checked:bg-accent/15 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-accent">{g.name}</span></label>
          ))}</div></fieldset>
        <label className="flex items-center gap-3"><input type="checkbox" name="autoplay" defaultChecked={prefs.autoplay ?? true} className="h-4 w-4 accent-[var(--color-accent)]" /> Autoplay next episode</label>
        <button className="btn btn-primary">Save changes</button>
      </form>
    </div>
  );
}
