/**
 * A clear message for a failed edge-function call. The server's own message wins when it sent one
 * (those already say whether anything was charged). Without one (the platform stopped the function,
 * or the network failed), the status decides.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function callErrorData(status: number | undefined, data: any, rawMessage?: string): Record<string, unknown> {
  if (data && typeof data === "object" && (typeof data.message === "string" || typeof data.error === "string")) return data;
  const raw = rawMessage ?? "";
  // supabase-js: FunctionsFetchError ("Failed to send a request…") — the request never got an answer.
  if (!status || /failed to send|failed to fetch|network|load failed/i.test(raw)) {
    return { error: "network", message: "Couldn't reach our server. Check your internet connection and try again." };
  }
  // 546 = the platform stopped the function (time or memory limit); 504/408 = timed out.
  // The run is charged only when the function finishes successfully, so none of these charge.
  if (status === 546 || status === 504 || status === 408) {
    return { error: "timeout", message: "This took too long and was stopped. Please try again. You were not charged." };
  }
  if (status === 429) return { error: "busy", message: "Too many requests right now. Please try again in about a minute. You were not charged." };
  if (status >= 500) return { error: "server", message: "Something went wrong on our side. Please try again. You were not charged." };
  return { error: raw || `Request failed (${status})` };
}
