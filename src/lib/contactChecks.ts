/*
 * Checks for contact details people show to others (Meet Nudge host profile, retest B016): a website or
 * LinkedIn link that opens, an email and a phone number that can be used. Blank is fine (all optional).
 */

/** The link as it should be saved ("example.com" → "https://example.com"), or null when it isn't a web address. */
export function normaliseUrl(raw: string): string | null {
  const t = raw.trim();
  if (!t) return "";
  const withScheme = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(withScheme);
    if (!/^https?:$/.test(u.protocol) || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname) || /\s/.test(t)) return null;
    return u.toString().replace(/\/$/, u.pathname === "/" && !t.endsWith("/") ? "" : "/");
  } catch {
    return null;
  }
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s.trim());
export const isPhone = (s: string) => {
  const digits = s.replace(/[\s\-().]/g, "");
  return /^\+?\d{10,15}$/.test(digits);
};

/** Messages by field for a host profile, and the cleaned values to save. */
export function hostProfileProblems(p: { business_url?: string; linkedin_url?: string; email?: string; phone?: string }) {
  const errors: Record<string, string> = {};
  const fixed: Record<string, string> = {};
  if (p.business_url?.trim()) {
    const u = normaliseUrl(p.business_url);
    if (u === null) errors.business_url = "Enter a website address, like example.com.";
    else fixed.business_url = u;
  }
  if (p.linkedin_url?.trim()) {
    const u = normaliseUrl(p.linkedin_url);
    if (u === null || !/(^|\.)linkedin\.com$/i.test(new URL(u).hostname)) errors.linkedin_url = "Enter your LinkedIn link, like linkedin.com/in/your-name.";
    else fixed.linkedin_url = u;
  }
  if (p.email?.trim() && !isEmail(p.email)) errors.email = "Enter an email address, like name@example.com.";
  if (p.phone?.trim() && !isPhone(p.phone)) errors.phone = "Enter a phone number with 10 to 15 digits.";
  return { errors, fixed };
}
