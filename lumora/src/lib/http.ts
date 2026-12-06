export class HttpError extends Error {
  constructor(public status: number, message: string, public retryAfterMs?: number) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
}

/**
 * fetch with timeout + exponential backoff with jitter.
 * Retries on network errors, 408, 429 and 5xx (honouring Retry-After). 4xx errors fail fast.
 */
export async function fetchWithRetry(url: string, init: RequestInit = {}, opts: RetryOptions = {}): Promise<Response> {
  const { retries = 3, baseDelayMs = 500, timeoutMs = 12000 } = opts;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) return res;
      const retryable = res.status === 408 || res.status === 429 || res.status >= 500;
      const ra = Number(res.headers.get("retry-after"));
      const err = new HttpError(res.status, `HTTP ${res.status} for ${new URL(url).pathname}`, ra ? ra * 1000 : undefined);
      if (!retryable) throw err;
      lastErr = err;
    } catch (e) {
      clearTimeout(timer);
      if (e instanceof HttpError && !(e.status === 408 || e.status === 429 || e.status >= 500)) throw e;
      lastErr = e;
    }
    if (attempt < retries) {
      const retryAfter = lastErr instanceof HttpError ? lastErr.retryAfterMs : undefined;
      await sleep(retryAfter ?? baseDelayMs * 2 ** attempt + Math.random() * 250);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
