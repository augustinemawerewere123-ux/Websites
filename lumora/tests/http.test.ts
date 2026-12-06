import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWithRetry, HttpError } from "@/lib/http";

afterEach(() => vi.restoreAllMocks());
const res = (status: number, headers: Record<string, string> = {}) => new Response("x", { status, headers });

describe("fetchWithRetry", () => {
  it("retries 5xx then succeeds", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(res(503, { "retry-after": "0" })).mockResolvedValueOnce(res(200));
    const r = await fetchWithRetry("https://x.test/a", {}, { baseDelayMs: 1 });
    expect(r.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("retries on 429 honouring Retry-After", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(res(429, { "retry-after": "0" })).mockResolvedValueOnce(res(200));
    await fetchWithRetry("https://x.test/a", {}, { baseDelayMs: 1 });
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("fails fast on 404", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(res(404));
    await expect(fetchWithRetry("https://x.test/a", {}, { baseDelayMs: 1 })).rejects.toBeInstanceOf(HttpError);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("gives up after the retry budget", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(res(500, { "retry-after": "0" }));
    await expect(fetchWithRetry("https://x.test/a", {}, { retries: 2, baseDelayMs: 1 })).rejects.toBeTruthy();
    expect(f).toHaveBeenCalledTimes(3);
  });
  it("retries network errors", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(res(200));
    await fetchWithRetry("https://x.test/a", {}, { baseDelayMs: 1 });
    expect(f).toHaveBeenCalledTimes(2);
  });
});
