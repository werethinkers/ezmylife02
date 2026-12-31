// Reads why an AI provider refused a request (429 and friends) and turns it into a message a
// customer can act on: when to try again, and that nothing was charged.
// Pure (no Deno, no fetch), so the browser test bundle can check it.

export interface Refusal {
  /** HTTP status the provider returned (0 = network error or timeout). */
  status: number;
  /** Seconds the provider asked us to wait, when it said. */
  retryAfter?: number;
  /** The provider's daily quota is used up: retrying today will not help. */
  daily?: boolean;
  /** The key has no quota at all for this model ("limit: 0"): retrying will never help. */
  noQuota?: boolean;
  /** The request ran out of time. */
  timeout?: boolean;
}

const secondsOf = (s: string) => {
  const n = parseFloat(s);
  return Number.isFinite(n) && n >= 0 ? Math.ceil(n) : undefined;
};

/** Reads a provider's error answer. `retryAfterHeader` is the HTTP Retry-After header, if any. */
export function readRefusal(status: number, retryAfterHeader: string | null, body: string): Refusal {
  const out: Refusal = { status };
  if (retryAfterHeader) {
    const n = secondsOf(retryAfterHeader);
    if (n !== undefined) out.retryAfter = n;
    else {
      const at = Date.parse(retryAfterHeader);
      if (!Number.isNaN(at)) out.retryAfter = Math.max(0, Math.ceil((at - Date.now()) / 1000));
    }
  }
  // Gemini: details[].retryDelay "37s", or "Please retry in 37.6s." in the message.
  const delay = body.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/) ?? body.match(/retry in (\d+(?:\.\d+)?)\s*s/i);
  if (out.retryAfter === undefined && delay) out.retryAfter = secondsOf(delay[1]);
  if (/PerDay/i.test(body)) out.daily = true;
  if (/limit:\s*0\b/.test(body)) out.noQuota = true;
  return out;
}

export interface Verdict {
  status: number;
  message: string;
  /** Seconds to wait before trying again, when known. */
  retryAfter?: number;
}

const NOT_CHARGED = "You were not charged.";

/** "about 40 seconds", "about 2 minutes", "about 1 hour". */
export function waitText(seconds: number): string {
  if (seconds < 60) return `about ${Math.max(5, Math.ceil(seconds / 5) * 5)} seconds`;
  const m = Math.ceil(seconds / 60);
  if (m < 60) return `about ${m} minute${m === 1 ? "" : "s"}`;
  const h = Math.ceil(m / 60);
  return `about ${h} hour${h === 1 ? "" : "s"}`;
}

/**
 * One customer message for a failed image after every provider was tried.
 * A provider that is only busy for a while wins over one whose quota is gone for the day,
 * because the shortest honest wait is the useful one.
 */
export function imageVerdict(refusals: Refusal[], what = "picture"): Verdict {
  // A key with no quota at all ("limit: 0", or the gateway's 402 "out of credits") says nothing
  // about whether the service is busy, so it never hides another provider's real reason.
  const real = refusals.filter((r) => !r.noQuota);
  if (!real.length) {
    return refusals.length
      ? { status: 503, message: `Making ${what}s is not available right now. Please try again later. ${NOT_CHARGED}` }
      : { status: 502, message: `The ${what} couldn't be made just now. Please try again in a minute. ${NOT_CHARGED}` };
  }
  const busy = real.filter((r) => r.status === 429);
  const shortBusy = busy.filter((r) => !r.daily);
  if (shortBusy.length) {
    const waits = shortBusy.map((r) => r.retryAfter).filter((n): n is number => typeof n === "number");
    // A refusal that names no wait at all is the service's usage limit, not a busy minute: "try again in about
    // 1 minute" was shown on every try for over an hour (Food Menu Photo Studio, batch 5 F099). Say it plainly.
    if (!waits.length) {
      return { status: 429, retryAfter: 900, message: `The ${what} maker has hit its usage limit for now, so no ${what}s can be made at the moment. Please try again later. ${NOT_CHARGED}` };
    }
    const retryAfter = Math.min(...waits);
    return {
      status: 429,
      retryAfter,
      message: `Too many ${what}s are being made right now. Please try again in ${waitText(retryAfter)}. ${NOT_CHARGED}`,
    };
  }
  if (busy.length) {
    return { status: 429, retryAfter: 6 * 3600, message: `The ${what} maker has reached its limit for today. Please try again tomorrow. ${NOT_CHARGED}` };
  }
  if (real.every((r) => r.timeout)) {
    return { status: 504, message: `The ${what} took too long to make. Please try again. ${NOT_CHARGED}` };
  }
  return { status: 502, message: `The ${what} couldn't be made just now. Please try again in a minute. ${NOT_CHARGED}` };
}

/**
 * Same idea for text answers (chat), with its own wording (batch 6, F115):
 * - "busy" only for a 429 or 503, and the advice is a minute unless the provider named its own wait. A 429 that
 *   named no wait used to read "try again in about 15 minutes", for errors that cleared seconds later.
 * - a timeout says it took too long; anything else says it couldn't answer.
 * chat() has already tried once more by itself before any of these reach the customer.
 */
export function chatVerdict(refusals: Refusal[]): Verdict {
  const say = (status: number, message: string, retryAfter?: number): Verdict => ({ status, message: `${message} ${NOT_CHARGED}`, ...(retryAfter ? { retryAfter } : {}) });
  const real = refusals.filter((r) => !r.noQuota);
  if (!real.length) {
    return refusals.length ? say(503, "The AI is not available right now. Please try again later.") : say(502, "The AI couldn't answer just now. Please try again in a minute.");
  }
  const busy = real.filter((r) => r.status === 429 || r.status === 503);
  const shortBusy = busy.filter((r) => !r.daily);
  if (shortBusy.length) {
    const waits = shortBusy.map((r) => r.retryAfter).filter((n): n is number => typeof n === "number" && n > 0);
    const wait = waits.length ? Math.min(...waits) : 60;
    return say(429, `The AI is busy right now. Please try again in ${waits.length ? waitText(wait) : "a minute"}.`, wait);
  }
  if (busy.length) return say(429, "The AI has reached its limit for today. Please try again tomorrow.", 6 * 3600);
  if (real.every((r) => r.timeout || r.status === 504)) return say(504, "This took too long. Please try again.");
  return say(502, "The AI couldn't answer just now. Please try again in a minute.");
}

/** A chat call that is worth one automatic retry: the provider was busy for a moment (429/503, not a daily
 *  limit) and asked for a short wait or none. */
export function retryableBusy(refusals: Refusal[], maxWaitS = 10): number | null {
  const short = refusals.filter((r) => !r.noQuota && !r.daily && (r.status === 429 || r.status === 503));
  if (!short.length) return null;
  const waits = short.map((r) => r.retryAfter).filter((n): n is number => typeof n === "number");
  const wait = waits.length ? Math.min(...waits) : 2;
  return wait <= maxWaitS ? wait : null;
}

/** Why a model stopped with no text, read as a content decision (quoting published text, a safety stop). */
export const BLOCK_REASONS = new Set(["SAFETY", "PROHIBITED_CONTENT", "RECITATION", "SPII", "BLOCKLIST", "LANGUAGE", "content_filter", "recitation", "safety"]);

export const CANT_WORK_MESSAGE =
  "The AI can't work from this text as written. Shorten any quoted text (song lyrics, articles, book passages) or put it in your own words, then try again. You were not charged.";
