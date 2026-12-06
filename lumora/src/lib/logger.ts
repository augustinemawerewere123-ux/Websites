import { hasServiceRole } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

type Level = "debug" | "info" | "warn" | "error";

/** Logs to stdout and (when configured) the system_logs table shown in the admin dashboard. */
export async function log(level: Level, source: string, message: string, context?: Record<string, unknown>) {
  const line = `[${level}] ${source}: ${message}`;
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line, context ?? "");
  if (level === "debug" || !hasServiceRole()) return;
  try {
    await createAdminClient().from("system_logs").insert({ level, source, message: message.slice(0, 1000), context: context ?? null });
  } catch {
    /* never let logging break a request */
  }
}

export const logger = {
  info: (s: string, m: string, c?: Record<string, unknown>) => log("info", s, m, c),
  warn: (s: string, m: string, c?: Record<string, unknown>) => log("warn", s, m, c),
  error: (s: string, m: string, c?: Record<string, unknown>) => log("error", s, m, c),
};
