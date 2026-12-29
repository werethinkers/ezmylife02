// Festive Campaign Planner: the festival's date given to the model instead of guessed.
// Dev-site bug report, batch 5 (Dec 29 2026, F096): Holi 2027 was planned for 15 March; it is 23 March 2027.
// Fixed-date days are worked out for any year. Festivals that follow the lunar calendar are listed only where the
// date is known; for the rest the model is told to write [confirm in the calendar] rather than guess.
// Add each year's dates here (from the Government of India holiday list) as the year comes up.
// No imports, so the tests run it under Node as well as Deno.

export const FESTIVE_APP = "festive-campaign-planner";

const FIELD = { festival: "Festival or season", start: "Campaign start date" } as const;

/** Lunar-calendar festivals: the main day, by year. */
const LUNAR: Record<string, Record<number, string>> = {
  "Diwali": { 2026: "2026-11-08" },
  "Dussehra / Navratri": { 2026: "2026-10-20" },
  "Holi": { 2027: "2027-03-23" },
  "Raksha Bandhan": { 2026: "2026-08-28" },
};
/** Same date every year (month, day). */
const FIXED: Record<string, [number, number, string]> = {
  "Christmas and New Year": [12, 25, "Christmas, 25 December; New Year's Day, 1 January"],
  "Independence Day sale": [8, 15, "Independence Day, 15 August"],
  "Valentine's Day": [2, 14, "Valentine's Day, 14 February"],
};

const fmt = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The next date of the festival on or after `from` (YYYY-MM-DD), or null when it isn't known. */
export function festivalDate(festival: string, from: string): string | null {
  const year = +from.slice(0, 4);
  const fixed = FIXED[festival];
  if (fixed) {
    for (const y of [year, year + 1]) {
      const iso = `${y}-${String(fixed[0]).padStart(2, "0")}-${String(fixed[1]).padStart(2, "0")}`;
      if (iso >= from) return iso;
    }
  }
  const known = LUNAR[festival];
  if (known) {
    const next = Object.values(known).sort().find((iso) => iso >= from);
    if (next) return next;
  }
  return null;
}

export function festivalFacts(inputs: Record<string, unknown> | undefined, today = new Date()): string {
  const festival = String(inputs?.[FIELD.festival] ?? "").trim();
  if (!festival) return "";
  const start = String(inputs?.[FIELD.start] ?? "").match(/\d{4}-\d{2}-\d{2}/)?.[0];
  const from = start ?? today.toISOString().slice(0, 10);
  const iso = festivalDate(festival, from);
  if (!iso) {
    return `Festival date: the date of ${festival} after ${fmt(from)} is not in our checked list. Do not guess it. Write it as [confirm in the calendar] and plan the countdown as days before the festival (D-14, D-7, D-1, D-day).`;
  }
  const days = Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  const note = FIXED[festival] ? ` (${FIXED[festival][2]})` : "";
  return `Festival date (checked; use exactly this date and never another): ${festival} is on ${fmt(iso)}${note}, ${days} days after ${start ? "the campaign start date" : "today"}. Date every countdown step from it.`;
}
