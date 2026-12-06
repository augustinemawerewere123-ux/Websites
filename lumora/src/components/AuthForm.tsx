"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type Mode = "login" | "register" | "forgot" | "reset";
const safeNext = (n: string | null) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/");

export default function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const sp = useSearchParams();
  const next = safeNext(sp.get("next"));
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr(""); setInfo(""); setBusy(true);
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    const supabase = createClient();
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace(next); router.refresh();
      } else if (mode === "register") {
        if (password.length < 8) throw new Error("Password must be at least 8 characters.");
        if (password !== String(f.get("confirm"))) throw new Error("Passwords do not match.");
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: String(f.get("name") ?? "").trim() || email.split("@")[0] }, emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
        if (error) throw error;
        if (data.session) { router.replace(next); router.refresh(); } else setInfo("Check your inbox to confirm your email, then sign in.");
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/reset-password` });
        if (error) throw error;
        setInfo("If that email has an account, a reset link is on its way.");
      } else {
        if (password.length < 8) throw new Error("Password must be at least 8 characters.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        router.replace("/account"); router.refresh();
      }
    } catch (ex: any) {
      setErr(ex?.message ?? "Something went wrong.");
    } finally { setBusy(false); }
  };

  const titles: Record<Mode, [string, string]> = { login: ["Welcome back", "Sign in"], register: ["Join Lumora", "Create account"], forgot: ["Reset your password", "Send reset link"], reset: ["Choose a new password", "Update password"] };
  return (
    <div className="grid min-h-[85vh] place-items-center px-4 pt-20">
      <form onSubmit={submit} className="glass w-full max-w-md space-y-4 rounded-3xl p-7 sm:p-9 animate-fade-up">
        <h1 className="font-display text-3xl font-bold">{titles[mode][0]}</h1>
        {mode === "register" && <label className="block"><span className="label">Display name</span><input name="name" className="input" autoComplete="nickname" maxLength={40} /></label>}
        {mode !== "reset" && <label className="block"><span className="label">Email</span><input name="email" type="email" required className="input" autoComplete="email" /></label>}
        {mode !== "forgot" && <label className="block"><span className="label">{mode === "reset" ? "New password" : "Password"}</span><input name="password" type="password" required minLength={mode === "login" ? 1 : 8} className="input" autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>}
        {mode === "register" && <label className="block"><span className="label">Confirm password</span><input name="confirm" type="password" required className="input" autoComplete="new-password" /></label>}
        {err && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{err}</p>}
        {info && <p role="status" className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">{info}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : titles[mode][1]}</button>
        <div className="flex justify-between text-sm text-muted">
          {mode === "login" && <><Link href="/forgot-password" className="hover:text-white">Forgot password?</Link><Link href={`/register?next=${encodeURIComponent(next)}`} className="hover:text-white">Create account</Link></>}
          {mode === "register" && <Link href={`/login?next=${encodeURIComponent(next)}`} className="hover:text-white">Already have an account?</Link>}
          {mode === "forgot" && <Link href="/login" className="hover:text-white">Back to sign in</Link>}
        </div>
      </form>
    </div>
  );
}
