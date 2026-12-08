// The daily challenge: a Quick Game on a mountain that is the same for everyone on the same day.
// Its seed comes from the date alone, so friends can compare their distances (a screenshot of the
// end screen); the best of the day is kept until the next day.

/** The day of a date, in local time: "2026-12-08". */
export function dayOf(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The mountain's seed for a day: the same for everyone, different every day. */
export function dailySeed(day: string): number {
  let h = 2166136261;
  for (const c of `raclette-${day}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 2147483647 || 1;
}

/** The day's best, as the save keeps it. */
export interface DailyBest { day: string; best: number }

/** The best of `today` (0 when the save's best is from another day). */
export function bestToday(d: DailyBest, today: string): number {
  return d.day === today ? d.best : 0;
}

/** Keeps a run of `meters` on `today`; returns the new best and whether it beat the old one. */
export function recordDaily(d: DailyBest, today: string, meters: number): { daily: DailyBest; record: boolean } {
  const before = bestToday(d, today);
  return meters > before ? { daily: { day: today, best: meters }, record: true } : { daily: { day: today, best: before }, record: false };
}
